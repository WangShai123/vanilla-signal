import { describe, expect, it } from 'vite-plus/test';

import {
  createResource,
  createRoot,
  createSignal,
  createSuspense,
  flushSync,
} from '../../src/index';

function tick(): Promise<void> {
  return Promise.resolve();
}

function deferred<T = unknown>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((next, fail) => {
    resolve = next;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe('async resource module', () => {
  it('loads with an undefined initial value and preserves a fulfilled undefined', async () => {
    const first = deferred<undefined>();
    const second = deferred<undefined>();
    const root = createRoot((dispose) => {
      const tasks = [first.promise, second.promise];
      const [read, controls] = createResource(() => tasks.shift()!, {
        initialValue: undefined,
        suspense: true,
      });
      return {
        read,
        controls,
        content: createSuspense(read, 'fallback'),
        dispose,
      };
    });

    try {
      expect(root.read.loading()).toBe(true);
      expect(root.controls.state.isStale).toBe(false);
      expect(root.content()).toBe('fallback');
      first.resolve(undefined);
      await tick();
      expect(root.content()).toBeUndefined();

      const result = root.controls.refetch();
      expect(root.controls.state.isStale).toBe(true);
      expect(root.read.loading()).toBe(false);
      expect(root.content()).toBeUndefined();
      second.resolve(undefined);
      await expect(result).resolves.toBeUndefined();
      expect(root.controls.state.isStale).toBe(false);
    } finally {
      root.dispose();
    }
  });

  it('suspends before the loading delay and resumes after the request settles', async () => {
    const request = deferred<string>();
    const dispose = createRoot((dispose) => {
      const [read] = createResource(() => request.promise, {
        suspense: true,
        loadingDelay: 10_000,
      });
      const content = createSuspense(read, 'fallback');
      expect(read.loading()).toBe(false);
      expect(content()).toBe('fallback');
      return { dispose, content };
    });
    request.resolve('ready');
    await tick();
    expect(dispose.content()).toBe('ready');
    dispose.dispose();
  });

  it('tracks the resource source independently of fetcher reads and calls onError', async () => {
    const [aux, setAux] = createSignal(0);
    const failure = new Error('failed');
    const errors: unknown[] = [];
    let calls = 0;
    const dispose = createRoot((dispose) => {
      createResource(
        true,
        () => {
          aux();
          calls++;
          throw failure;
        },
        { onError: (error) => errors.push(error) }
      );
      return dispose;
    });
    await tick();
    flushSync(() => setAux(1));
    expect(calls).toBe(1);
    expect(errors).toEqual([failure]);
    dispose();
  });
  it('loads, exposes latest data and reloads fetcher-only resources', async () => {
    const [user, controls] = createResource(
      (name: string | undefined) => ({ name: name || 'ada' }),
      {
        initialValue: { name: 'initial' },
      }
    );

    expect(user()).toEqual({ name: 'initial' });

    await Promise.race([
      controls.reload(),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('resource reload timeout')), 1000);
      }),
    ]);

    expect(user()).toEqual({ name: 'ada' });
    expect(user.latest()).toEqual({ name: 'ada' });
    expect(user.error()).toBeNull();
  });

  it('auto-loads falsey source values', async () => {
    const calls: boolean[] = [];
    const [enabled, controls] = createResource(false, async (value) => {
      calls.push(value);
      return value ? 'on' : 'off';
    });

    await tick();

    expect(calls).toEqual([false]);
    expect(enabled()).toBe('off');
    expect(controls.state.error).toBeNull();
  });

  it('records auto-load errors without creating unhandled rejections', async () => {
    const errors: unknown[] = [];
    const onUnhandled = (error: unknown) => errors.push(error);
    process.on('unhandledRejection', onUnhandled);

    try {
      const failure = new Error('auto load failed');
      const [id] = createSignal('bad');
      const [, controls] = createResource(id, () => {
        throw failure;
      });

      await tick();
      await tick();

      expect(controls.state.error).toBe(failure);
      expect(controls.state.loading).toBe(false);
      expect(errors).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('keeps reload errors rejectable for callers', async () => {
    const failure = new Error('manual reload failed');
    const [, controls] = createResource(async () => {
      throw failure;
    });

    await expect(controls.reload()).rejects.toBe(failure);
    expect(controls.state.error).toBe(failure);
  });

  it('ignores stale non-abort errors from older requests', async () => {
    const [id, setId] = createSignal('first');
    const requests: Array<{
      value: string;
      task: ReturnType<typeof deferred<string>>;
    }> = [];

    const [user, controls] = createResource(id, (value) => {
      const task = deferred<string>();
      requests.push({ value, task });
      return task.promise;
    });

    expect(requests.map((request) => request.value)).toEqual(['first']);

    flushSync(() => setId('second'));
    expect(requests.map((request) => request.value)).toEqual([
      'first',
      'second',
    ]);

    requests[1].task.resolve('second-data');
    await tick();
    expect(user()).toBe('second-data');
    expect(controls.state.error).toBeNull();

    requests[0].task.reject(new Error('stale failed'));
    await tick();
    await tick();

    expect(user()).toBe('second-data');
    expect(controls.state.error).toBeNull();
    expect(controls.state.loading).toBe(false);
  });

  it('aborts pending requests and clears loading timers on owner dispose', async () => {
    let signal: AbortSignal | undefined;
    let controls:
      | ReturnType<typeof createResource<string, undefined>>[1]
      | undefined;

    const dispose = createRoot((rootDispose) => {
      [, controls] = createResource(
        (_value, context) => {
          signal = context.signal;
          return new Promise<string>(() => undefined);
        },
        { loadingDelay: 5 }
      );
      return rootDispose;
    });

    dispose();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(signal?.aborted).toBe(true);
    expect(controls?.state.loading).toBe(false);
    expect(controls?.state.isStale).toBe(false);
  });
});
