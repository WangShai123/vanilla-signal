# vanilla-signal

> A SolidJS-style reactive core without the framework compiler or full UI layer, making it lighter and easier to embed in any JavaScript project.

`vanilla-signal` is a fine-grained reactive runtime that brings Signal-based reactive design to framework-free, dependency-free, build-free vanilla `JavaScript`.

If you are looking for a lightweight, focused, dependency-free reactive solution to enhance vanilla JS applications, `vanilla-signal` is designed for that role.

- [中文](./README_zh.md)

## Use Cases

- Gradually introduce reactivity into an existing large application built with traditional JavaScript or jQuery to upgrade a complex interactive module.
- Get a framework-level reactive development experience without bringing in a full frontend framework.
- Build a highly customized UI component library or tool that does not depend on a specific framework ecosystem.

## Design Goals

- Fine-grained updates: whichever signal/store field is read, only the matching effect or DOM binding updates when that field changes.
- Framework-free: does not depend on React/Vue/Solid, and does not require build tools.
- Complex UI state: supports deep objects, arrays, sorting, insertion, deletion, derived state, and async requests.
- Templates: use `` t`...` `` to create reactive DOM without a build step.
- Maintainable: organize business code into state, memo, effect, and DOM binding layers.

## Installation

npm:

```bash
npm install vanilla-signal
```

script:

```html
<!-- UMD global variable: vanillaSignal -->
<script src="https://unpkg.com/vanilla-signal/dist/index.umd.js"></script>
<script>
  const { createSignal } = vanillaSignal;
</script>

<!-- ESM import -->
<script type="module">
  import { createSignal } from 'https://unpkg.com/vanilla-signal/dist/index.js';
</script>
```

`vanilla-signal` is the npm/CDN package name. `vanillaSignal` is only the browser global exposed by the UMD bundle.

Use `t` for tagged templates in plain JavaScript or call `t(type, props, children)` to create a DOM element or component. For example, `t("button", null, "Save")` creates a button with no props. Pass an array for multiple children or use `h` with variadic children.

## Core Concepts

### Accessor

The read function of a signal is called an accessor:

```js
const [count, setCount] = createSignal(0);

count(); // read current value
setCount(1); // update
```

Reading an accessor inside reactive contexts such as `createEffect`, `createMemo`, `insert`, or dynamic `t` interpolations automatically creates dependencies.

### Owner and Cleanup

`createRoot`, `createScope`, `createEffect`, and list item roots all form an owner tree. Cleanup functions registered with `onCleanup` run before an effect re-runs or when an owner is disposed.

```js
const dispose = createRoot((dispose) => {
  const timer = setInterval(() => {}, 1000);
  onCleanup(() => clearInterval(timer));
  return dispose;
});

dispose();
```

### Recommended Structure

The recommended style is structured development: keep business logic and view rendering separate so the code stays easier to test and maintain.

- **Define state**: use `createDeepStore` to create reactive storage for business data such as lists and filter conditions.
- **Derive values**: use `createMemo` to create cached derived data based on state, such as the visible rows after filtering.
- **Render views**: use `render` with `t` templates to bind state and derived data to the DOM, and use control-flow helpers such as `For` and `Show` for lists and conditions.

```js
const state = createDeepStore({
  rows: [],
  filter: '',
});

const visibleRows = createMemo(() => {
  return state.rows.filter((row) => row.name.includes(state.filter));
});

render(
  () => t`
  <section>
    <input value=${() => state.filter} onInput=${(e) => {
      state.filter = e.currentTarget.value;
    }}>
    ${For({
      each: visibleRows,
      key: (row) => row.id,
      children: (row) => t`<div>${() => row().name}</div>`,
    })}
  </section>
`,
  document.querySelector('#app')
);
```

## Lazy and async views

`Lazy` mounts its children the first time an on-screen placeholder intersects the viewport and its optional `when` condition is true. The mounted content stays in place. Set `root`, `rootMargin`, or `threshold` to adjust the intersection. Without `IntersectionObserver`, the `when` condition controls the initial mount.

`Loading` renders `fallback` while its `children` accessor is pending and calls `errored(error)` on failure. It accepts a returned promise or a read from a resource configured with `suspense` and `throwErrors`. Only the most recent evaluation can update the view.

```js
import { Lazy, Loading, render, t } from 'vanilla-signal';

render(
  Lazy({
    children: () =>
      Loading({
        fallback: () => t`<p aria-busy="true">Loading…</p>`,
        children: async () => {
          const response = await fetch('/api/report');
          if (!response.ok) throw new Error('Could not load report');
          const report = await response.json();
          return () => t`<p>${report.title}</p>`;
        },
        errored: () => t`<p>Could not load report</p>`,
      }),
  }),
  document.querySelector('#report')
);
```

Read reactive request inputs before the first `await`. Return a render accessor to create DOM bindings within the mounted view's lifecycle.

## API Overview

| Category                    | API                                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Core Reactive               | `createSignal`, `createEffect`, `createMemo`, `createWatch`, `createSelector`, `access`                                                  |
| Scheduling                  | `batch`, `untrack`, `flushSync`, `startTransition`                                                                                       |
| Lifecycle                   | `createRoot`, `createScope`, `onCleanup`, `onMount`, `getOwner`                                                                          |
| Error Handling              | `createErrorBoundary`, `catchError`                                                                                                      |
| Store                       | `createStore`, `createDeepStore`, `createReadonly`, `isStore`, `isReadonlyStore`, `raw`, `storeVersion`, `produce`, `unwrap`, `snapshot` |
| Async                       | `createResource`, `createSuspense`                                                                                                       |
| DOM                         | `insert`, `render`, `bindText`, `bindAttr`, `bindStyle`, `bindClass`, `bindShow`, `bindIf`, `bindList`                                   |
| Render control              | `For`, `Show`, `Lazy`, `Loading`, `createListKey`, `createCompositeKey`                                                                  |
| Templates and DOM factories | `t`, `h`, `Fragment`, `html`                                                                                                             |
| Utils                       | `createDebounced`, `createThrottled`                                                                                                     |
| Devtools                    | `emit`, `getDevtoolsSnapshot`                                                                                                            |

## Detailed Documentation

- [Documentation](./tutorial/README.md)
