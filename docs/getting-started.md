# 快速开始

`vanilla-signal` 是运行时 Signal 库，提供类似 Solid 的响应式原语，并支持无构建、CDN、原生浏览器使用。

## 安装

```bash
npm install vanilla-signal
```

ESM：

```js
import { createSignal, createEffect } from 'vanilla-signal';
```

UMD：

```html
<script src="https://unpkg.com/vanilla-signal/dist/index.umd.js"></script>
<script>
  const { createSignal, createEffect } = vanillaSignal;
</script>
```

`vanilla-signal` 是 CDN 包名，`vanillaSignal` 是 UMD 产物暴露的浏览器全局变量。

CDN ESM：

```html
<script type="module">
  import { createSignal } from 'https://unpkg.com/vanilla-signal/dist/index.js';
</script>
```

## 最小示例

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
    document.getElementById('app')
  );
</script>
```

## 基本心智模型

- `createSignal` 保存基础响应式值。
- `createEffect` 在读取过的值变化后重新执行副作用。
- `createMemo` 缓存派生值。
- `createDeepStore` 管理对象和数组。
- `render`、`insert`、`jsx` 把响应式值绑定到 DOM。

## 文档路径

- 响应式核心：[core/index.md](./core/index.md)
- 对象状态：[store/index.md](./store/index.md)
- 异步数据：[async/index.md](./async/index.md)
- DOM 绑定：[dom/index.md](./dom/index.md)
- JSX runtime：[jsx/index.md](./jsx/index.md)
