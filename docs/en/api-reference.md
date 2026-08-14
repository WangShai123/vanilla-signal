# API Reference

## Core

| API                       | Purpose                               |
| ------------------------- | ------------------------------------- |
| `access`                  | Read a plain value or an accessor     |
| `createSignal`            | Create a primitive reactive value     |
| `createEffect`            | Create a reactive side effect         |
| `createComputed`          | Semantic alias of `createEffect`      |
| `createMemo`              | Create a cached derived value         |
| `createWatch`             | Watch one or more sources for changes |
| `createSelector`          | Create a selected-key predicate       |
| `batch`                   | Batch multiple updates                |
| `untrack`                 | Read without dependency tracking      |
| `flushSync`               | Flush the effect queue synchronously  |
| `startTransition`         | Schedule updates at lower priority    |
| `createRoot`              | Create a root owner                   |
| `createScope`             | Create a manually disposable scope    |
| `onCleanup` / `onDispose` | Register cleanup functions            |
| `onMount`                 | Run a mount callback in a microtask   |
| `createErrorBoundary`     | Create an error boundary              |
| `catchError`              | Catch synchronous errors              |
| `getOwner`                | Get the current owner                 |

## Store

| API               | Purpose                                   |
| ----------------- | ----------------------------------------- |
| `createStore`     | Create a shallow store                    |
| `createDeepStore` | Create a deep store                       |
| `createReadonly`  | Create a deeply readonly store            |
| `isStore`         | Check whether a value is a store proxy    |
| `isReadonlyStore` | Check whether a value is a readonly proxy |
| `raw`             | Get the original object behind a store    |
| `storeVersion`    | Read the whole-store version              |
| `produce`         | Run mutable updates inside a batch        |
| `unwrap`          | Deeply unwrap store proxies               |
| `snapshot`        | Create a plain-object snapshot            |

## Async

| API              | Purpose                                   |
| ---------------- | ----------------------------------------- |
| `createResource` | Manage async data state                   |
| `createSuspense` | Catch Promise reads and return a fallback |

## DOM

| API                  | Purpose                                    |
| -------------------- | ------------------------------------------ |
| `insert`             | Insert static or dynamic renderable values |
| `render`             | Mount UI into a container                  |
| `bindText`           | Bind text content                          |
| `bindAttr`           | Bind attributes                            |
| `bindStyle`          | Bind styles                                |
| `bindClass`          | Bind class toggles                         |
| `bindShow`           | Bind display visibility                    |
| `bindIf`             | Conditionally mount a DOM block            |
| `bindList`           | Render keyed lists                         |
| `createListKey`      | Create a single-field key function         |
| `createCompositeKey` | Create a composite-key function            |
| `Show`               | Conditional rendering component            |
| `For`                | Keyed list component                       |

## JSX

| API                       | Purpose                                   |
| ------------------------- | ----------------------------------------- |
| `h` / `createElement`     | JSX classic runtime / hyperscript factory |
| `Fragment`                | JSX Fragment                              |
| `jsx` / `jsxs` / `jsxDEV` | JSX automatic runtime and tagged template |
| `html`                    | Parse an HTML string into nodes           |

## Devtools

| API                   | Purpose                        |
| --------------------- | ------------------------------ |
| `emit`                | Manually send a devtools event |
| `getDevtoolsSnapshot` | Get a reactive graph snapshot  |
| `devtoolsSnapshot`    | Alias of `getDevtoolsSnapshot` |

## Utils

| API               | Purpose                     |
| ----------------- | --------------------------- |
| `createDebounced` | Create a debounced accessor |
| `createThrottled` | Create a throttled accessor |

## Types

Common types include `Accessor`, `Setter`, `SignalTuple`, `MemoAccessor`, `Renderable`, `Component`, `ResourceAccessor`, `ResourceControls`, `ForProps`, `ShowProps`, `DeepReadonly`, `UnwrapStore`, `StoreOptions`, `RawOptions`, `DebugOptions`, `SignalDevtoolsEvent`, and `SignalGraphSnapshot`.
