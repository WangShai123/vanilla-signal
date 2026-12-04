import { JSDOM } from 'jsdom';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import {
  For,
  bindList,
  createDeepStore,
  createEffect,
  createListKey,
  createMemo,
  createReadonly,
  createResource,
  createRoot,
  createSignal,
  flushSync,
  h,
  html,
  isReadonlyStore,
  isStore,
  jsx,
  onCleanup,
  raw,
  render,
  snapshot,
  storeVersion,
  unwrap,
} from '../../src/index';

function setupDOM(markup = '<div id="app"></div>') {
  const dom = new JSDOM(markup);
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  globalThis.Text = dom.window.Text;
  globalThis.Element = dom.window.Element;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.Event = dom.window.Event;
  globalThis.MouseEvent = dom.window.MouseEvent;
}

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timeout`)), 1000);
    }),
  ]);
}

describe('documentation examples smoke tests', () => {
  beforeEach(() => setupDOM());

  it('runs the README signal, cleanup, and list organization examples', () => {
    const [count, setCount] = createSignal(0);

    expect(count()).toBe(0);
    expect(setCount(1)).toBe(1);

    let cleared = false;
    const disposeTimer = createRoot((dispose) => {
      const timer = window.setInterval(() => undefined, 1000);
      const clear = vi.spyOn(window, 'clearInterval');
      onCleanup(() => window.clearInterval(timer));

      createEffect(() => count());
      return () => {
        dispose();
        cleared = clear.mock.calls.some(([id]) => id === timer);
        clear.mockRestore();
      };
    });

    disposeTimer();
    expect(cleared).toBe(true);

    const state = createDeepStore({
      rows: [
        { id: '1', name: 'Ada' },
        { id: '2', name: 'Grace' },
      ],
      filter: 'A',
    });
    const visibleRows = createMemo(() => {
      return state.rows.filter((row) => row.name.includes(state.filter));
    });
    const app = document.getElementById('app') as HTMLElement;

    render(
      () => jsx`
        <section>
          <input
            value=${() => state.filter}
            onInput=${(event: InputEvent) => {
              state.filter = (event.currentTarget as HTMLInputElement).value;
            }}
          />
          ${For({
            each: visibleRows,
            key: (row) => row.id,
            children: (row) => jsx`<div>${() => row().name}</div>`,
          })}
        </section>
      `,
      app
    );

    expect(app.textContent).toContain('Ada');
    expect(app.textContent).not.toContain('Grace');

    const input = app.querySelector('input') as HTMLInputElement;
    input.value = 'G';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();

    expect(app.textContent).toContain('Grace');
    expect(app.textContent).not.toContain('Ada');
  });

  it('runs core and store module examples', () => {
    const [count, setCount] = createSignal(0);
    const doubled = createMemo(() => count() * 2);
    const values: number[] = [];

    createEffect(() => {
      values.push(doubled());
    });

    flushSync(() => setCount(2));

    expect(values).toEqual([0, 4]);

    const state = createDeepStore({
      user: { name: 'Ada' },
      items: [] as Array<{ id: number }>,
    });

    state.user.name = 'Grace';
    state.items.push({ id: 1 });

    const readonlyState = createReadonly(state, { strictReadonly: true });

    expect(() => {
      Reflect.set(readonlyState.user, 'name', 'Alan');
    }).toThrow(TypeError);
    expect(isStore(state)).toBe(true);
    expect(isReadonlyStore(readonlyState)).toBe(true);
    expect(raw(state, { warn: false })).toBeTypeOf('object');
    expect(snapshot(state)).toEqual({
      user: { name: 'Grace' },
      items: [{ id: 1 }],
    });
    expect(unwrap(state)).toEqual(snapshot(state));
    expect(storeVersion(state)).toBeTypeOf('number');
    expect(storeVersion(state)).toBeGreaterThanOrEqual(0);
  });

  it('runs DOM, JSX, SVG, and HTML helper examples', () => {
    const app = document.getElementById('app') as HTMLElement;
    const dispose = render(jsx`<button>Save</button>`, app);

    expect(app.textContent).toBe('Save');
    dispose();

    const state = createDeepStore({
      items: [
        { id: '1', name: 'Ada' },
        { id: '2', name: 'Grace' },
      ],
    });
    const anchor = document.createComment('list');
    app.append(anchor);

    bindList(
      anchor,
      () => state.items,
      (item, index, itemAccessor) => jsx`
        <div data-id=${item.id}>
          ${() => `${index()}:${itemAccessor().name}`}
        </div>
      `,
      { key: createListKey('id') }
    );

    expect(app.textContent).toContain('0:Ada');
    expect(app.textContent).toContain('1:Grace');

    state.items.reverse();
    flushSync();

    expect(app.textContent).toContain('0:Grace');
    expect(app.textContent).toContain('1:Ada');

    const button = h('button', { onClick: () => undefined }, 'Save');
    const icon = jsx('svg', {
      viewBox: '0 0 10 10',
      children: jsx('circle', { cx: 5, cy: 5, r: 4 }),
    });
    const node = html('<span>ready</span>');

    expect(button).toBeInstanceOf(window.HTMLButtonElement);
    expect(icon.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect((icon as SVGSVGElement).querySelector('circle')).toBeTruthy();
    expect((node as HTMLElement).textContent).toBe('ready');
  });

  it('runs async createResource examples without unhandled rejections', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      json: async () => ({
        id: url.split('/').pop() ?? '1',
        name: 'Ada',
      }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    let user!: ReturnType<
      typeof createResource<{ id: string; name: string } | null>
    >[0];
    let controls!: ReturnType<
      typeof createResource<{ id: string; name: string } | null>
    >[1];
    const dispose = createRoot((rootDispose) => {
      [user, controls] = createResource<{ id: string; name: string } | null>(
        () => fetch('/api/user').then((res) => res.json()),
        { initialValue: null }
      );
      return rootDispose;
    });

    expect(user()).toBeNull();

    await withTimeout(controls.reload(), 'resource reload');

    expect(user()).toEqual({ id: 'user', name: 'Ada' });
    expect(user.loading()).toBe(false);
    expect(user.error()).toBeNull();
    expect(user.latest()).toEqual({ id: 'user', name: 'Ada' });

    controls.mutate((previous) => ({
      id: previous?.id ?? 'user',
      name: 'Grace',
    }));

    expect(user()).toEqual({ id: 'user', name: 'Grace' });

    const [id] = createSignal('1');
    let selectedUser!: ReturnType<
      typeof createResource<{ id: string; name: string }, string>
    >[0];
    let selectedControls!: ReturnType<
      typeof createResource<{ id: string; name: string }, string>
    >[1];
    const disposeSelected = createRoot((rootDispose) => {
      [selectedUser, selectedControls] = createResource(
        id,
        async (currentId) => {
          const res = await fetch(`/api/users/${currentId}`);
          return res.json();
        }
      );
      return rootDispose;
    });

    await withTimeout(selectedControls.reload('1'), 'source resource reload');

    expect(selectedUser.latest()).toEqual({ id: '1', name: 'Ada' });

    await withTimeout(selectedControls.refetch('2'), 'source resource refetch');

    expect(selectedUser.latest()).toEqual({ id: '2', name: 'Ada' });

    disposeSelected();
    dispose();
  });
});
