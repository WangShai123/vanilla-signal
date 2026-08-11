# Changelog

## 1.1.2

- refactor: JS to TS

## 1.1.3

- fixed: `bindList` / `For` keyed 列表精准局部更新
- fixed: `queueTask` Promise warning
- test: keyed 列表 DOM mutation 精度测试

## 1.1.4

- fixed: `bindList` / `For` keyed 列表复用项通知精度
- test: keyed 列表 itemAccessor 通知精度测试

## 1.1.5

- feat: typescript 类型补全

## 1.1.6

- refactor: 源码按功能域拆分为 `core`、`store`、`async`、`dom`、`jsx`、`devtools`、`types`，建立内部类型边界
- refactor: `src/index.ts` 收敛为单入口 re-export。
- test: 按模块划分的新增单元测试，覆盖 core runtime、store proxy、resource、DOM bindings、keyed list、JSX/template、devtools hook。
- test: 新增 jsdom 最小测试声明，支持 DOM/JSX 测试在当前 TS 配置下通过。
