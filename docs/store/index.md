# Store

源码目录：`src/store/`

Store 模块负责对象和数组的响应式代理。它依赖 Core 的 signal 和 batch 能力，但不依赖 DOM、JSX 或 Async。

## API

### createStore

创建浅层 store。只有第一层属性会被代理。

```js
import { createEffect, createStore } from 'vanilla-signal';

const state = createStore({ count: 0, nested: { value: 1 } });

createEffect(() => {
  console.log(state.count);
});

state.count++;
```

### createDeepStore

创建深层 store。嵌套对象和数组会在读取时懒代理。

```js
import { createDeepStore } from 'vanilla-signal';

const state = createDeepStore({
  user: { name: 'Ada' },
  items: [],
});

state.user.name = 'Grace';
state.items.push({ id: 1 });
```

### createReadonly

创建深层只读 store。读取仍可追踪，写入、删除和数组变异会被阻止。

```js
const readonlyState = createReadonly(state);
```

### produce

在 `batch` 中执行可变更新。

```js
produce(state, (draft) => {
  draft.user.name = 'Grace';
  draft.items.push({ id: 2 });
});
```

### unwrap / snapshot

将 store proxy 转为普通对象。

```js
const data = snapshot(state);
const raw = unwrap(state);
```

## 代理边界

- plain object 和 array 会被代理。
- `Date`、`Map`、`Set`、class instance 不会被代理。
- 通过原始对象引用绕过 proxy 的写入不会触发响应式更新。
