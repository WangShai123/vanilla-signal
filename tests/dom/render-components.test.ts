import { JSDOM } from 'jsdom';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';

import {
  Lazy,
  Loading,
  createErrorBoundary,
  createResource,
  createSignal,
  flushSync,
  onCleanup,
  render,
  t,
} from '../../src/index';

class TestObserver {
  static instances: TestObserver[] = [];
  target?: Element;
  disconnect = vi.fn();

  constructor(
    private readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit
  ) {
    TestObserver.instances.push(this);
  }

  observe(target: Element) {
    this.target = target;
  }

  report(intersectionRatio: number) {
    this.callback(
      [
        {
          target: this.target,
          isIntersecting: intersectionRatio > 0,
          intersectionRatio,
        } as IntersectionObserverEntry,
      ],
      this as unknown as IntersectionObserver
    );
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
}

let dom: JSDOM;
let host: HTMLElement;

beforeEach(() => {
  dom = new JSDOM('<main></main>');
  vi.stubGlobal('window', dom.window);
  vi.stubGlobal('document', dom.window.document);
  vi.stubGlobal('Node', dom.window.Node);
  host = document.querySelector('main')!;
  TestObserver.instances.length = 0;
});

afterEach(() => {
  dom.window.close();
  vi.unstubAllGlobals();
});

describe('Lazy', () => {
  it('waits for both viewport intersection and the when gate, then keeps children mounted', () => {
    vi.stubGlobal('IntersectionObserver', TestObserver);
    const [when, setWhen] = createSignal(false);
    const [message, setMessage] = createSignal('first');
    const cleanup = vi.fn();
    const children = vi.fn(() => {
      onCleanup(cleanup);
      return t`<p>${message}</p>`;
    });
    const dispose = render(
      () =>
        t`<section>${Lazy({
          when,
          root: host,
          rootMargin: '10px',
          threshold: 0.5,
          children,
        })}</section>`,
      host
    );

    const [observer] = TestObserver.instances;
    expect(observer.options).toEqual({
      root: host,
      rootMargin: '10px',
      threshold: 0.5,
    });
    expect(host.contains(observer.target!)).toBe(true);
    flushSync(() => observer.report(1));
    expect(children).not.toHaveBeenCalled();
    flushSync(() => observer.report(0.25));
    flushSync(() => setWhen(true));
    expect(children).not.toHaveBeenCalled();
    flushSync(() => observer.report(0.5));
    expect(host.textContent).toBe('first');
    expect(observer.disconnect).toHaveBeenCalledOnce();
    expect(host.contains(observer.target!)).toBe(false);

    flushSync(() => {
      setWhen(false);
      setMessage('updated');
    });
    expect(children).toHaveBeenCalledOnce();
    expect(host.textContent).toBe('updated');
    dispose();
    expect(cleanup).toHaveBeenCalledOnce();
    expect(host.childNodes).toHaveLength(0);
  });

  it('disconnects before mounting when disposed and ignores a late observer callback', () => {
    vi.stubGlobal('IntersectionObserver', TestObserver);
    const children = vi.fn(() => 'late');
    const dispose = render(Lazy({ children }), host);
    const [observer] = TestObserver.instances;
    dispose();
    flushSync(() => observer.report(1));
    expect(observer.disconnect).toHaveBeenCalledOnce();
    expect(children).not.toHaveBeenCalled();
    expect(host.childNodes).toHaveLength(0);
  });

  it('uses the when gate when IntersectionObserver is unavailable', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const [when, setWhen] = createSignal(false);
    const dispose = render(Lazy({ when, children: () => 'mounted' }), host);
    expect(host.textContent).toBe('');
    flushSync(() => setWhen(true));
    expect(host.textContent).toBe('mounted');
    dispose();
  });
});

describe('Loading', () => {
  it('renders fallback, ignores superseded results and stops rendering after disposal', async () => {
    const first = deferred<string>();
    const second = deferred<() => Node | Node[]>();
    const third = deferred<string>();
    const [request, setRequest] = createSignal(0);
    const tasks = [first.promise, second.promise, third.promise];
    const children = vi.fn(() => tasks[request()]);
    const view = Loading({ fallback: 'loading', children });
    expect(children).not.toHaveBeenCalled();
    const dispose = render(view, host);
    expect(host.textContent).toBe('loading');

    flushSync(() => setRequest(1));
    const cleanup = vi.fn();
    second.resolve(() => {
      onCleanup(cleanup);
      return t`<p>ready</p>`;
    });
    await second.promise;
    flushSync();
    first.resolve('stale');
    await first.promise;
    flushSync();
    expect(children).toHaveBeenCalledTimes(2);
    expect(host.textContent).toBe('ready');

    flushSync(() => setRequest(2));
    expect(cleanup).toHaveBeenCalledOnce();
    expect(host.textContent).toBe('loading');
    dispose();
    third.resolve('late');
    await third.promise;
    flushSync();
    expect(host.childNodes).toHaveLength(0);
  });

  it('renders async errors and retries when a dependency changes', async () => {
    const task = deferred<string>();
    const [retry, setRetry] = createSignal(false);
    const failure = new Error('offline');
    const dispose = render(
      Loading({
        fallback: () => t`<p>waiting</p>`,
        children: () => (retry() ? 'online' : task.promise),
        errored: (error) => (error === failure ? 'offline' : 'other error'),
      }),
      host
    );
    expect(host.textContent).toBe('waiting');
    task.reject(failure);
    await task.promise.catch(() => {});
    flushSync();
    expect(host.textContent).toBe('offline');
    flushSync(() => setRetry(true));
    expect(host.textContent).toBe('online');
    dispose();
  });

  it('resumes a suspended resource read', async () => {
    const task = deferred<string>();
    const dispose = render(() => {
      const [data] = createResource(() => task.promise, {
        suspense: true,
        throwErrors: true,
      });
      return Loading({ fallback: 'skeleton', children: data });
    }, host);
    expect(host.textContent).toBe('skeleton');
    task.resolve('resource value');
    await task.promise;
    flushSync();
    expect(host.textContent).toBe('resource value');
    dispose();
  });

  it('propagates errors to the current owner when errored is omitted', () => {
    const failure = new Error('render failed');
    const boundary = createErrorBoundary(() => {
      render(
        Loading({
          children: () => {
            throw failure;
          },
        }),
        host
      );
    });
    expect(boundary.error()).toBe(failure);
    boundary.dispose();
  });
});
