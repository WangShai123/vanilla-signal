import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vite-plus/test';

import { emit } from '../../src/devtools/hook';
import {
  createDeepStore,
  createEffect,
  createResource,
  createRoot,
  createSignal,
  bindList,
  flushSync,
  getDevtoolsSnapshot,
  type SignalDevtoolsEvent,
  t,
} from '../../src/index';

function installHook(
  events: SignalDevtoolsEvent[] = []
): SignalDevtoolsEvent[] {
  const dom = new JSDOM('<div id="app"></div>');
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  globalThis.Text = dom.window.Text;
  window.__SIGNAL_DEVTOOLS__ = {
    enabled: true,
    emit(event) {
      events.push(event);
    },
  };
  return events;
}

describe('devtools hook module', () => {
  it('is safe when no devtools hook is installed', () => {
    expect(() => emit('test:event', { ok: true })).not.toThrow();
  });

  it('does not register nodes while disabled or retain disposed owners', () => {
    installHook();
    window.__SIGNAL_DEVTOOLS__!.enabled = false;
    const before = getDevtoolsSnapshot();
    for (let index = 0; index < 10; index++) {
      createRoot((dispose) => {
        const [read] = createSignal(index);
        createEffect(read);
        dispose();
      });
    }
    expect(getDevtoolsSnapshot()).toEqual(before);

    window.__SIGNAL_DEVTOOLS__!.enabled = true;
    const dispose = createRoot((dispose) => {
      createEffect(() => {}, { name: 'disposable' });
      return dispose;
    });
    expect(
      getDevtoolsSnapshot().computations.some(
        (node) => node.name === 'disposable'
      )
    ).toBe(true);
    dispose();
    expect(
      getDevtoolsSnapshot().computations.some(
        (node) => node.name === 'disposable'
      )
    ).toBe(false);
    expect(
      getDevtoolsSnapshot().owners.some((node) => node.name === 'disposable')
    ).toBe(false);
  });

  it('emits stable events and graph snapshots for core dependencies', () => {
    const events = installHook();
    const [count, setCount] = createSignal(0, { debugName: 'count' });

    createEffect(
      () => {
        count();
      },
      { debugName: 'count-effect' }
    );

    flushSync(() => setCount(1));

    const snapshot = getDevtoolsSnapshot();
    const countSource = snapshot.sources.find(
      (source) => source.name === 'count'
    );
    const effect = snapshot.computations.find(
      (computation) => computation.name === 'count-effect'
    );

    expect(events.every((event) => typeof event.timestamp === 'number')).toBe(
      true
    );
    expect(events.map((event) => event.type)).toContain('dependency:add');
    expect(events.map((event) => event.type)).toContain('source:update');
    expect(events.map((event) => event.type)).toContain('computation:run');
    expect(countSource?.observers).toContain(effect?.id);
    expect(effect?.sources).toContain(countSource?.id);
    expect(effect?.lastTrigger?.name).toBe('count');
  });

  it('skips event delivery when hook is disabled', () => {
    const events = installHook();
    window.__SIGNAL_DEVTOOLS__!.enabled = false;

    const [count, setCount] = createSignal(0, { debugName: 'disabled-count' });
    createEffect(() => count(), { debugName: 'disabled-effect' });
    flushSync(() => setCount(1));

    expect(events).toEqual([]);
  });

  it('emits store, resource and list events', async () => {
    const events = installHook();
    const state = createDeepStore(
      {
        items: [{ id: 'a', name: 'Ada' }],
      },
      { debugName: 'state' }
    );

    createEffect(
      () => {
        return state.items[0]?.name;
      },
      { debugName: 'store-reader' }
    );

    flushSync(() => {
      state.items[0].name = 'Grace';
    });

    const [user, controls] = createResource(() => ({ name: 'Ada' }), {
      debugName: 'user-resource',
    });
    await controls.reload();
    user();

    const app = document.getElementById('app') as HTMLElement;
    const anchor = document.createComment('list');
    app.append(anchor);
    bindList(
      anchor,
      () => state.items,
      (item) => t('span', { 'data-id': item.id }, item.name),
      { key: (item) => item.id, debugName: 'user-list' }
    );

    expect(events.map((event) => event.type)).toContain('store:set');
    expect(events.map((event) => event.type)).toContain('resource:start');
    expect(events.map((event) => event.type)).toContain('resource:success');
    expect(events.map((event) => event.type)).toContain('list:update');
  });

  it('adds owner path to computation error events', () => {
    const events = installHook();

    expect(() => {
      createRoot(
        () => {
          createEffect(
            () => {
              throw new Error('boom');
            },
            { debugName: 'broken-effect' }
          );
        },
        { debugName: 'screen-root' }
      );
    }).toThrow('boom');

    const errorEvent = events.find(
      (event) => event.type === 'computation:error'
    );

    expect(errorEvent?.payload.ownerPath).toContain('screen-root');
    expect(errorEvent?.payload.ownerPath).toContain('broken-effect');
  });
});
