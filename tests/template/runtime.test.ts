import { JSDOM } from 'jsdom';
import { beforeEach, describe, expect, it } from 'vite-plus/test';

import {
  createRoot,
  createSignal,
  flushSync,
  Fragment,
  h,
  Show,
  t,
} from '../../src/index';

function setupDOM() {
  const dom = new JSDOM('<div></div>');
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  globalThis.Text = dom.window.Text;
}

describe('template module', () => {
  beforeEach(() => setupDOM());

  it('keeps dynamic t slots in tables', () => {
    const [name, setName] = createSignal('Ada');
    const view =
      t`<table><tbody><tr>${() => t`<td>${name()}</td>`}</tr></tbody></table>` as HTMLTableElement;
    expect(view.rows[0].cells[0].textContent).toBe('Ada');
    flushSync(() => setName('Grace'));
    expect(view.rows[0].cells[0].textContent).toBe('Grace');
  });

  it('creates html and svg elements through h/t', () => {
    const button = h('button', { class: 'primary' }, 'Save');
    const gradient = h(
      'linearGradient',
      { id: 'brand' },
      h('stop', { offset: '0%' })
    );
    const icon = t('svg', { viewBox: '0 0 10 10' }, h('defs', null, gradient));

    expect(button).toBeInstanceOf(window.HTMLButtonElement);
    expect(button.textContent).toBe('Save');
    expect(icon.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(gradient.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(icon.querySelector('linearGradient')).toBe(gradient);
  });

  it('renders a reactive child or array from the third argument', () => {
    const [label, setLabel] = createSignal('Save');
    const button = t('button', null, [0, ': ', label]);

    expect(button.textContent).toBe('0: Save');
    flushSync(() => setLabel('Saved'));
    expect(button.textContent).toBe('0: Saved');
  });

  it('passes the third argument to a component as its children prop', () => {
    const [name, setName] = createSignal('Ada');
    const view = t(Show<string>, { when: name, fallback: 'Guest' }, (value) =>
      t('strong', null, value)
    );
    const host = t('div', null, view);

    expect(host.querySelector('strong')?.textContent).toBe('Ada');
    flushSync(() => setName(''));
    expect(host.textContent).toBe('Guest');
  });

  it('updates tagged template dynamic values', () => {
    const [name, setName] = createSignal('Ada');
    const node = t`<span>${name}</span>` as HTMLElement;

    expect(node.textContent).toBe('Ada');

    flushSync(() => setName('Grace'));

    expect(node.textContent).toBe('Grace');
  });

  it('diffs style and classList object props', () => {
    const [styles, setStyles] = createSignal<Record<string, string>>({
      color: 'red',
      backgroundColor: 'blue',
    });
    const [classes, setClasses] = createSignal<Record<string, boolean>>({
      active: true,
      pending: true,
    });
    const node = t('div', {
      style: styles,
      classList: classes,
    }) as HTMLElement;

    expect(node.style.color).toBe('red');
    expect(node.style.backgroundColor).toBe('blue');
    expect(node.classList.contains('active')).toBe(true);
    expect(node.classList.contains('pending')).toBe(true);

    flushSync(() => {
      setStyles({ color: 'green' });
      setClasses({ active: false, done: true });
    });

    expect(node.style.color).toBe('green');
    expect(node.style.backgroundColor).toBe('');
    expect(node.classList.contains('active')).toBe(false);
    expect(node.classList.contains('pending')).toBe(false);
    expect(node.classList.contains('done')).toBe(true);
  });

  it('keeps falsy Fragment children that are renderable text', () => {
    const node = h('div', null, h(Fragment, null, 0, '')) as HTMLElement;

    expect(node.textContent).toBe('0');
    expect(node.childNodes).toHaveLength(2);
    expect(node.childNodes[0].textContent).toBe('0');
    expect(node.childNodes[1].textContent).toBe('');
  });

  it('cleans event listeners when the owner is disposed', () => {
    const clicks: string[] = [];
    let button!: HTMLButtonElement;
    const dispose = createRoot((rootDispose) => {
      button = h('button', { onClick: () => clicks.push('click') });
      return rootDispose;
    });

    button.click();
    dispose();
    button.click();

    expect(clicks).toEqual(['click']);
  });
});
