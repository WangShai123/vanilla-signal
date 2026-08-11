# Devtools

源码目录：`src/devtools/`

1.1.6 只完成 devtools hook 的模块边界拆分；响应式图、依赖追踪可视化和调试面板属于后续版本。

## Hook

运行时内部会通过 `emit(type, payload)` 发送调试事件。如果页面上存在 `window.__SIGNAL_DEVTOOLS__`，则会调用它的 `emit` 方法。

```js
window.__SIGNAL_DEVTOOLS__ = {
  emit(type, payload) {
    console.log(type, payload);
  },
};
```

## 当前边界

- Devtools hook 不影响运行时核心逻辑。
- 未安装 hook 时，`emit` 是安全 no-op。
- 不要把当前事件 payload 当成稳定 public API。
