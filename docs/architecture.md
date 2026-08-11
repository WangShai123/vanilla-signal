# 1.1.6 源码结构

1.1.6 将原来的单文件实现拆分为按功能域维护的源码目录，同时保持 public API、打包入口和浏览器使用方式不变。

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
  devtools/
  types/
```

## 构建产物

构建仍输出：

- `dist/index.js`
- `dist/index.umd.js`
- `dist/index.d.ts`
