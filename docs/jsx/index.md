# JSX

源码目录：`src/jsx/`

JSX 模块提供 hyperscript、JSX runtime 和无构建 tagged template。它复用 DOM 模块的插入和属性处理能力。

## h / createElement

```js
import { h } from 'vanilla-signal';

const button = h('button', { onClick: save }, 'Save');
```

`createElement` 是 `h` 的别名，适合 classic JSX runtime。

## jsx / jsxs / jsxDEV

可作为 automatic JSX runtime 使用，也可作为 tagged template 使用。

```js
import { jsx } from 'vanilla-signal';

const node = jsx('button', {
  children: 'Save',
  onClick: save,
});
```

无构建 tagged template：

```js
const view = jsx`
  <button onClick=${save}>
    count: ${count}
  </button>
`;
```

## Fragment

```js
const view = h(Fragment, null, h('span', null, 'A'), h('span', null, 'B'));
```

## SVG

`h` / `jsx` 会根据标签名为 SVG 元素使用 SVG namespace。

```js
const icon = jsx('svg', {
  viewBox: '0 0 10 10',
  children: jsx('circle', { cx: 5, cy: 5, r: 4 }),
});
```

## html

将 HTML 字符串解析成 DOM 节点。

```js
const node = html('<span>ready</span>');
```
