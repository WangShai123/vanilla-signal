# API 速查

所有 API 从包入口导入。

```js
import { createSignal, createEffect } from 'vanilla-signal';
```

## Core

| API                       | 用途                         |
| ------------------------- | ---------------------------- |
| `access`                  | 读取普通值或 accessor        |
| `createSignal`            | 创建基础响应式值             |
| `createEffect`            | 创建响应式副作用             |
| `createComputed`          | `createEffect` 的语义别名    |
| `createMemo`              | 创建缓存派生值               |
| `createWatch`             | 监听一个或多个 source 的变化 |
| `createSelector`          | 创建选中态判断函数           |
| `batch`                   | 批量合并更新                 |
| `untrack`                 | 在不收集依赖的环境读取       |
| `flushSync`               | 同步刷新 effect 队列         |
| `startTransition`         | 低优先级调度更新             |
| `createRoot`              | 创建根 owner                 |
| `createScope`             | 创建可手动销毁的作用域       |
| `onCleanup` / `onDispose` | 注册清理函数                 |
| `onMount`                 | 微任务中执行挂载回调         |
| `createErrorBoundary`     | 创建错误边界                 |
| `catchError`              | 捕获同步错误                 |
| `getOwner`                | 获取当前 owner               |

## Store

| API               | 用途                            |
| ----------------- | ------------------------------- |
| `createStore`     | 创建浅层 store                  |
| `createDeepStore` | 创建深层 store                  |
| `createReadonly`  | 创建深层只读 store              |
| `isStore`         | 判断是否为 store proxy          |
| `isReadonlyStore` | 判断是否为 readonly store proxy |
| `raw`             | 获取 store 原始对象             |
| `storeVersion`    | 读取 store 整体版本             |
| `produce`         | 在 batch 中执行可变更新         |
| `unwrap`          | 深度解开 store proxy            |
| `snapshot`        | 创建普通对象快照                |

## Async

| API              | 用途                         |
| ---------------- | ---------------------------- |
| `createResource` | 管理异步数据状态             |
| `createSuspense` | 捕获 Promise 并返回 fallback |

## DOM

| API                  | 用途                   |
| -------------------- | ---------------------- |
| `insert`             | 插入静态或动态可渲染值 |
| `render`             | 挂载 UI 到容器         |
| `bindText`           | 绑定文本内容           |
| `bindAttr`           | 绑定属性               |
| `bindStyle`          | 绑定样式               |
| `bindClass`          | 绑定 class 开关        |
| `bindShow`           | 绑定 display 显隐      |
| `bindIf`             | 条件挂载 DOM 块        |
| `bindList`           | keyed 列表渲染         |
| `createListKey`      | 创建单字段 key 函数    |
| `createCompositeKey` | 创建复合 key 函数      |
| `Show`               | 条件渲染组件           |
| `For`                | keyed 列表组件         |

## JSX

| API                       | 用途                                     |
| ------------------------- | ---------------------------------------- |
| `h` / `createElement`     | JSX classic runtime / hyperscript 工厂   |
| `Fragment`                | JSX Fragment                             |
| `jsx` / `jsxs` / `jsxDEV` | JSX automatic runtime 与 tagged template |
| `html`                    | 解析 HTML 字符串为节点                   |

## Devtools

| API                   | 用途                         |
| --------------------- | ---------------------------- |
| `emit`                | 手动发送 devtools 事件       |
| `getDevtoolsSnapshot` | 获取响应式图快照             |
| `devtoolsSnapshot`    | `getDevtoolsSnapshot` 的别名 |

## Utils

| API               | 用途              |
| ----------------- | ----------------- |
| `createDebounced` | 创建防抖 accessor |
| `createThrottled` | 创建节流 accessor |

## Types

常用类型包括 `Accessor`、`Setter`、`SignalTuple`、`MemoAccessor`、`Renderable`、`Component`、`ResourceAccessor`、`ResourceControls`、`ForProps`、`ShowProps`、`DeepReadonly`、`UnwrapStore`、`StoreOptions`、`RawOptions`、`DebugOptions`、`SignalDevtoolsEvent`、`SignalGraphSnapshot`。
