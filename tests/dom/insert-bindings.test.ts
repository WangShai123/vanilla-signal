import { JSDOM } from 'jsdom';
import { beforeEach, describe, expect, it } from 'vite-plus/test';

import {
  bindClass,
  bindIf,
  bindStyle,
  bindText,
  createSignal,
  createRoot,
  flushSync,
  insert,
  onCleanup,
  render,
} from '../../src/index';

function setupDOM(markup = '<div id="app"></div>') {
  const dom = new JSDOM(markup);
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  globalThis.Text = dom.window.Text;
}

describe('dom insert and bindings modules', () => {
  beforeEach(() => setupDOM());

  it('updates nested accessors independently and removes all their nodes on dispose', () => {
    const host = document.querySelector('div')!;
    const [value, setValue] = createSignal('initial');
    const dispose = render(['[', [value], ']'], host);
    flushSync(() => setValue('next'));
    expect(host.textContent).toBe('[next]');
    dispose();
    expect(host.childNodes.length).toBe(0);
  });

  it('keeps a visible branch mounted until its condition changes', () => {
    const host = document.querySelector('div')!;
    const anchor = document.createComment('anchor');
    host.append(anchor);
    const [label, setLabel] = createSignal('first');
    const [visible, setVisible] = createSignal(true);
    const dispose = createRoot((dispose) => {
      bindIf(anchor, visible, () => {
        const initial = label();
        return [initial, label];
      });
      return dispose;
    });

    flushSync(() => setLabel('second'));
    expect(host.textContent).toBe('firstsecond');
    flushSync(() => setVisible(false));
    expect(host.textContent).toBe('');
    flushSync(() => setVisible(true));
    expect(host.textContent).toBe('secondsecond');
    dispose();
    expect(Array.from(host.childNodes)).toEqual([anchor]);
  });

  it('disposes the previous render before mounting again in the same container', () => {
    const host = document.querySelector('div')!;
    let disposed = 0;
    const first = render(() => {
      onCleanup(() => disposed++);
      return 'old';
    }, host);
    const second = render(() => 'new', host);
    first();
    expect(disposed).toBe(1);
    expect(host.textContent).toBe('new');
    second();
  });

  it('updates inserted dynamic text in place', () => {
    const app = document.getElementById('app') as HTMLElement;
    const [name, setName] = createSignal('Ada');

    const cleanup = insert(app, name);

    expect(app.textContent).toBe('Ada');

    flushSync(() => setName('Grace'));

    expect(app.textContent).toBe('Grace');
    cleanup();
    expect(app.textContent).toBe('');
  });

  it('binds text and classes to existing elements', () => {
    const el = document.createElement('button');
    const [active, setActive] = createSignal(false);
    const [label, setLabel] = createSignal('Save');

    bindText(el, label);
    bindClass(el, 'is-active', active);

    expect(el.textContent).toBe('Save');
    expect(el.classList.contains('is-active')).toBe(false);

    flushSync(() => {
      setLabel('Saved');
      setActive(true);
    });

    expect(el.textContent).toBe('Saved');
    expect(el.classList.contains('is-active')).toBe(true);
  });

  it('diffs object style bindings and clears removed keys', () => {
    const el = document.createElement('div');
    const [styles, setStyles] = createSignal<Record<string, string>>({
      color: 'red',
      backgroundColor: 'blue',
    });

    bindStyle(el, styles);

    expect(el.style.color).toBe('red');
    expect(el.style.backgroundColor).toBe('blue');

    flushSync(() => setStyles({ color: 'green' }));

    expect(el.style.color).toBe('green');
    expect(el.style.backgroundColor).toBe('');
  });
});
