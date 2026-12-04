import { JSDOM } from 'jsdom';
import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { bindList, createDeepStore, h } from '../../src/index';

function setupDOM(markup = '<ul id="list"><!----></ul>') {
  const dom = new JSDOM(markup);
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  globalThis.Text = dom.window.Text;
}

describe('dom list module', () => {
  beforeEach(() => setupDOM());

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
