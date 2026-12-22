import { JSDOM } from 'jsdom';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import {
  bindList,
  createDeepStore,
  createSignal,
  flushSync,
  For,
  h,
  render,
} from '../../src/index';

function setupDOM(markup = '<ul id="list"><!----></ul>') {
  const dom = new JSDOM(markup);
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  globalThis.Text = dom.window.Text;
}

describe('dom list module', () => {
  beforeEach(() => setupDOM());

  it('keeps the prior rows on duplicate keys and clears them on the next valid update', () => {
    const host = document.querySelector('ul')!;
    const [items, setItems] = createSignal([{ id: 1, label: 'first' }]);
    const dispose = render(
      () => For({ each: items, children: (item) => item().label }),
      host
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      flushSync(() =>
        setItems([
          { id: 1, label: 'new' },
          { id: 1, label: 'duplicate' },
        ])
      );
      expect(warn).toHaveBeenCalledOnce();
      expect(host.textContent).toBe('first');
      flushSync(() => setItems([]));
      expect(host.textContent).toBe('');
    } finally {
      dispose();
      warn.mockRestore();
    }
  });

  it('updates and moves dynamic row roots and unmounts all rows', () => {
    const host = document.querySelector('ul')!;
    const [items, setItems] = createSignal([
      { id: 1, label: '' },
      { id: 2, label: 'two' },
    ]);
    const list = For({
      each: items,
      children: (item) => () => (item().label ? [item().label, '!'] : null),
    });
    const dispose = render(list, host);
    expect(host.textContent).toBe('two!');
    flushSync(() =>
      setItems([
        { id: 2, label: 'second' },
        { id: 1, label: 'first' },
      ])
    );
    expect(host.textContent).toBe('second!first!');
    dispose();
    expect(host.childNodes.length).toBe(0);
    flushSync(() => setItems([{ id: 3, label: 'late' }]));
    expect(host.childNodes.length).toBe(0);
  });

  it('reuses keyed nodes when list order changes', async () => {
    const list = document.getElementById('list') as HTMLUListElement;
    const anchor = list.firstChild as Comment;
    const items = createDeepStore([
      { id: 'a', name: 'Ada' },
      { id: 'g', name: 'Grace' },
    ]);

    bindList(
      anchor,
      items,
      (item) => h('li', { 'data-id': item.id }, item.name),
      { key: (item) => item.id }
    );

    const firstAda = list.querySelector('[data-id="a"]');
    items.reverse();
    await Promise.resolve();

    expect(list.textContent).toBe('GraceAda');
    expect(list.querySelector('[data-id="a"]')).toBe(firstAda);
  });
});
