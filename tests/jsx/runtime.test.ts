import { JSDOM } from 'jsdom';
import { beforeEach, describe, expect, it } from 'vitest';

import { createSignal, flushSync, h, jsx } from '../../src/index';

function setupDOM() {
  const dom = new JSDOM('<div></div>');
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  globalThis.Text = dom.window.Text;
}

describe('jsx runtime and template modules', () => {
  beforeEach(() => setupDOM());

  it('creates html and svg elements through h/jsx', () => {
    const button = h('button', { class: 'primary' }, 'Save');
    const icon = jsx('svg', { viewBox: '0 0 10 10' });

    expect(button).toBeInstanceOf(window.HTMLButtonElement);
    expect(button.textContent).toBe('Save');
    expect(icon.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });

  it('updates tagged template dynamic values', () => {
    const [name, setName] = createSignal('Ada');
    const node = jsx`<span>${name}</span>` as HTMLElement;

    expect(node.textContent).toBe('Ada');

    flushSync(() => setName('Grace'));

    expect(node.textContent).toBe('Grace');
  });
});
