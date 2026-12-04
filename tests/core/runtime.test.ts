import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import {
  batch,
  createErrorBoundary,
  createEffect,
  createMemo,
  createRoot,
  createScope,
  createSignal,
  flushSync,
  onCleanup,
  onMount,
  startTransition,
} from '../../src/index';

const originalNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  process.env.NODE_ENV = originalNodeEnv;
  vi.restoreAllMocks();
});

describe('core runtime module', () => {
  it('tracks signals, memos and batched effect updates', () => {
    const [count, setCount] = createSignal(1);
    const doubled = createMemo(() => count() * 2);
    const values: number[] = [];

    createEffect(() => {
      values.push(doubled());
    });

    expect(values).toEqual([2]);

    flushSync(() => {
      batch(() => {
        setCount(2);
        setCount(3);
      });
    });

    expect(values).toEqual([2, 6]);
  });

  it('disposes nested cleanups with createRoot', () => {
    const cleanups: string[] = [];
    const dispose = createRoot((rootDispose) => {
      onCleanup(() => cleanups.push('cleanup'));
      return rootDispose;
    });

    dispose();

    expect(cleanups).toEqual(['cleanup']);
  });

  it('runs cleanups in LIFO order before rerunning effects', () => {
    const [count, setCount] = createSignal(0);
    const events: string[] = [];

    const effect = createEffect(() => {
      const value = count();
      events.push(`run:${value}`);
      onCleanup(() => events.push(`cleanup-a:${value}`));
      onCleanup(() => events.push(`cleanup-b:${value}`));
    });

    flushSync(() => setCount(1));
    effect.dispose();

    expect(events).toEqual([
      'run:0',
      'cleanup-b:0',
      'cleanup-a:0',
      'run:1',
      'cleanup-b:1',
      'cleanup-a:1',
    ]);
  });

  it('disposes nested owners before root cleanups', () => {
    const events: string[] = [];
    const dispose = createRoot((rootDispose) => {
      onCleanup(() => events.push('root'));
      createEffect(() => {
        onCleanup(() => events.push('effect'));
      });
      createScope(() => {
        onCleanup(() => events.push('scope'));
      });
      return rootDispose;
    });

    dispose();

    expect(events).toEqual(['scope', 'effect', 'root']);
  });

  it('skips onMount callbacks when owner is disposed before the microtask', async () => {
    const events: string[] = [];
    const dispose = createRoot((rootDispose) => {
      onMount(() => events.push('mount'));
      return rootDispose;
    });

    dispose();
    await Promise.resolve();

    expect(events).toEqual([]);
  });

  it('warns in development when lifecycle APIs are called without an owner', async () => {
    process.env.NODE_ENV = 'development';
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const events: string[] = [];

    onCleanup(() => events.push('cleanup'));
    onMount(() => events.push('mount'));
    await Promise.resolve();

    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0][0]).toContain('onCleanup()');
    expect(warn.mock.calls[1][0]).toContain('onMount()');
    expect(events).toEqual(['mount']);
  });

  it('captures owner errors with createErrorBoundary', () => {
    const [count, setCount] = createSignal(0);
    const boundary = createErrorBoundary(() => {
      createEffect(() => {
        if (count() > 0) throw new Error('boom');
      });
    });

    expect(boundary.hasError()).toBe(false);

    flushSync(() => setCount(1));

    expect(boundary.hasError()).toBe(true);
    expect(boundary.error()).toBeInstanceOf(Error);
    expect(boundary.error()?.message).toBe('boom');

    boundary.dispose();
  });

  it('runs transition effects after normal synchronous work', async () => {
    const [count, setCount] = createSignal(0);
    const values: number[] = [];

    createEffect(() => {
      values.push(count());
    });

    startTransition(() => setCount(1));

    expect(values).toEqual([0]);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(values).toEqual([0, 1]);
  });
});
