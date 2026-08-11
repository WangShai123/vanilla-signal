# 源码结构

源码按功能域维护，同时保持 core public API、主打包入口和浏览器使用方式稳定。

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

## 入口

`src/index.ts` 只做 re-export。用户仍从包入口导入：

```js
import { createSignal, createDeepStore, render, jsx } from 'vanilla-signal';
```

不要依赖源码子路径作为 public API。

## 依赖方向

- `core` 不依赖 Store、Async、DOM 或 JSX。
- `store` 依赖 `core`，不依赖 DOM/JSX。
- `async` 依赖 `core` 和 `store`。
- `dom` 依赖 `core`。
- `jsx` 依赖 `dom` 和 `core`。
- `utils` 依赖 `core`，并由主入口 re-export。
- `devtools` 和 `types` 是共享边界模块。

## 测试结构

测试从 1.1.6 开始按模块放置：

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

## 构建产物

构建仍输出：

- `dist/index.js`
- `dist/index.umd.js`
- `dist/index.d.ts`

`dist/index.js` 是 ESM 产物。由于 `package.json` 已声明 `"type": "module"`，当前版本继续保留 `index.js` 命名，不额外输出 `.mjs`，避免 CDN 和 npm 用户出现双 ESM 路径。

`dist/index.umd.js` 是浏览器 UMD 产物，全局变量为 `vanillaSignal`。`package.json` 的 `exports` 为包入口、`./jsx-runtime`、`./jsx-dev-runtime` 提供条件化导出；`sideEffects: false` 标记用于帮助 bundler tree-shaking。

当前只提供生产 minified 产物，不提供 sourcemap 或额外 dev build。主要使用场景是线上项目通过 npm bundler 或 script CDN 直接引用 `dist/`，因此发布包保持轻量；调试优先使用 `src/` 源码和 devtools snapshot。
