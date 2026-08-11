# Async

源码目录：`src/async/`

Async 模块负责异步数据状态和简单 suspense 读取。它依赖 Core 和 Store，不直接操作 DOM。

## createResource

管理异步请求状态，返回 `[resource, controls]`。

```js
import { createResource } from 'vanilla-signal';

const [user, controls] = createResource(
  () => fetch('/api/user').then((res) => res.json()),
  { initialValue: null }
);

user();
user.loading();
user.error();
user.latest();

controls.reload();
controls.mutate((previous) => ({ ...previous, name: 'Ada' }));
```

带 source：

```js
const [id, setId] = createSignal('1');

const [user] = createResource(id, async (currentId) => {
  const res = await fetch(`/api/users/${currentId}`);
  return res.json();
});
```

## Resource 状态

- `data`：当前数据。
- `latest`：最近一次成功数据。
- `loading`：是否加载中。
- `error`：当前错误。
- `isStale`：已有数据是否处于刷新中。

## createSuspense

捕获读取函数抛出的 Promise，pending 时返回 fallback。

```js
const content = createSuspense(
  () => readAsyncValue(),
  () => 'loading...'
);
```

当前实现是轻量 runtime helper，不等同完整框架级 Suspense boundary。
