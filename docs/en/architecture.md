# Source Structure

The source is maintained by feature domain while keeping the core public API, main bundle entry, and browser usage stable.

```text
src/
  index.ts
  core/
    runtime.ts
  store/
    proxy.ts
  async/
    resource.ts
    suspense.ts
  dom/
    insert.ts
    bindings.ts
    list.ts
    control-flow.ts
    props.ts
  jsx/
    runtime.ts
    template.ts
  utils/
    index.ts
  devtools/
    hook.ts
  types/
    public.ts
    internal.ts
```

## Entry

`src/index.ts` only re-exports public APIs.

```js
import { createSignal, createDeepStore, render, jsx } from 'vanilla-signal';
```

Do not depend on source subpaths as public APIs.

## Dependency Direction

- `core` does not depend on Store, Async, DOM, or JSX.
- `store` depends on `core`, but not DOM/JSX.
- `async` depends on `core` and `store`.
- `dom` depends on `core`.
- `jsx` depends on `dom` and `core`.
- `utils` depends on `core` and is re-exported by the main entry.
- `devtools` and `types` are shared boundary modules.

## Test Structure

Since 1.1.6, tests are organized by module:

```text
tests/
  core/
  store/
  async/
  dom/
  jsx/
  utils/
  devtools/
  types/
```

## Build Artifacts

The build still outputs:

- `dist/index.js`
- `dist/index.umd.js`
- `dist/index.d.ts`

`dist/index.js` is the ESM artifact. `package.json` declares `"type": "module"`.

`dist/index.umd.js` is the browser UMD artifact, with `vanillaSignal` as the global variable. The `exports` field in `package.json` provides conditional exports for the package entry, `./jsx-runtime`, and `./jsx-dev-runtime`; `sideEffects: false` helps bundlers with tree-shaking.

The package currently provides only production minified artifacts, without sourcemaps or an additional dev build. The main usage scenario is direct consumption of `dist/` in production projects through npm bundlers or script CDN links, so the published package stays lightweight. For debugging, prefer the `src/` source and devtools snapshots.

If you need sourcemaps or an additional dev build, build them yourself.

## Build Target

ES2022
