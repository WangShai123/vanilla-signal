# Getting Started

`vanilla-signal` is a runtime Signal library that provides Solid-like reactive primitives and supports no-build, CDN, native-browser usage.

## Installation

```bash
npm install vanilla-signal
```

ESM:

```js
import { createSignal, createEffect } from 'vanilla-signal';
```

UMD:

```html
<script src="https://unpkg.com/vanilla-signal/dist/index.umd.js"></script>
<script>
  const { createSignal, createEffect } = vanillaSignal;
</script>
```

`vanilla-signal` is the CDN package name. `vanillaSignal` is the browser global exposed by the UMD bundle.

CDN ESM:

```html
<script type="module">
  import { createSignal } from 'https://unpkg.com/vanilla-signal/dist/index.js';
</script>
```

## Minimal Example

```html
<div id="app"></div>
<script type="module">
  import { createSignal, jsx, render } from './dist/index.js';

  const [count, setCount] = createSignal(0);

  render(
    jsx`
      <button onClick=${() => setCount((value) => value + 1)}>
        count: ${count}
      </button>
    `,
    document.querySelector('#app')
  );
</script>
```

## Basic Mental Model

- `createSignal` stores primitive reactive values.
- `createEffect` re-runs side effects after the values it read change.
- `createMemo` caches derived values.
- `createDeepStore` manages objects and arrays.
- `render`, `insert`, and `jsx` bind reactive values to the DOM.

## Documentation Paths

- Reactive core: [core/index.md](./core/index.md)
- Object state: [store/index.md](./store/index.md)
- Async data: [async/index.md](./async/index.md)
- DOM bindings: [dom/index.md](./dom/index.md)
- JSX runtime: [jsx/index.md](./jsx/index.md)
