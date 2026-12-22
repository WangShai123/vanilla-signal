# Changelog

## 1.2.0

- 模板入口使用 `t`，支持 tagged template 及标签、组件的函数调用。原 `jsx(...)` 重命名为 `t(...)`。
- 函数调用使用 `t(type, props, children)`，将子节点作为第三个参数传入。组件所需的 `key` 可通过 `props.key` 传入。
- 移除 `jsx`、`jsxs`、`jsxDEV`、`createElement` 以及 `./jsx-runtime`、`./jsx-dev-runtime` 子路径。使用自动 JSX 转换的调用方需要迁移到 `t` 或 `h`。
- 将 `src/jsx` 改为 `src/template`，配置 `@core`、`@store` 等内部路径别名。
- 用泛型、条件类型及参数元组收拢函数签名。显式标注资源的错误类型时使用 `createResource<T, S, E>`，无数据源时将 `S` 写为 `undefined`。
- 移除公开别名 `createComputed`、`onDispose` 和 `devtoolsSnapshot`。
- 修复菱形依赖的中间值、effect 抛错后的队列恢复和 DevTools 节点保留。
- 完善 DOM 区间、列表 key 校验、模板表格插槽、Store 结构跟踪和异步资源状态。
- 新增 `Lazy`、`Loading` 条件渲染组件。

## 1.1.15

- chore: 构建目标 ES 2022
- docs: 新增 `docs/en/` 目录，对 `docs/zh/` 进行英文翻译。

## 1.1.14

- feat: 新增 `createDebounced`、`createThrottled` 轻量调度工具。
- docs: 新增 Utils 文档，补充 API 速查、架构和测试矩阵说明。
- test: 补充 debounce/throttle 运行时、类型契约和 package 主入口导出测试。

## 1.1.13

- feat: 新增 `npm run verify`，统一执行 check、build、test，供本地与 CI 复用。
- docs: 新增测试矩阵文档，明确 core/store/async/dom/jsx/devtools/types/packaging/docs 覆盖范围。
- test: 新增 README/docs 示例 smoke test，覆盖 signal、store、resource、DOM、JSX、SVG、HTML helper 代表性用法。

## 1.1.12

- feat: `package.json` 增加 `sideEffects: false`、条件化 `exports`，并提供 `./jsx-runtime` / `./jsx-dev-runtime` 子路径。
- docs: 修复 README CDN 包名，明确 ESM 继续使用 `dist/index.js`，评估后不额外输出 `.mjs`、sourcemap 或 dev build。
- test: 补充 package exports / CDN 路径 / tree-shaking 配置验证。

## 1.1.11

- fix: style/classList 对象绑定增加 previous key diff，移除上次存在、本次缺失的样式和 class。
- fix: `Fragment` 保留 `0`、空字符串等可渲染 falsy children。
- feat: 扩充常见 SVG 标签 namespace 覆盖。
- docs: 明确函数 prop 默认动态 accessor、HTML/template 安全边界、事件 cleanup 与 owner 的关系。
- test: 补充 style/classList diff、Fragment falsy children、SVG namespace 和事件 cleanup 回归测试。

## 1.1.10

- fix: `createResource` 支持 `false`、`0`、`''` 等 falsey source，只有 `undefined` 表示无 source。
- fix: source 自动加载失败写入 `state.error` 并吞掉内部 rejection，手动 `reload/refetch` 继续向调用方 reject。
- fix: 忽略过时请求的非 abort 错误，owner dispose 时自动 abort 当前请求、清理 loading timer 和 stale 状态。
- docs: 明确 `createSuspense` 是轻量 pending helper，不是框架级 Suspense boundary。
- test: 补充 falsey source、自动加载错误、手动 reload reject、stale error、dispose abort 和 resource controls/state 类型测试。

## 1.1.9

- fix: 开发环境下 `onCleanup` / `onMount` 无 active owner 时输出可读 warning，并保持生产行为不变。
- docs: 新增 Solid-like but not Solid 语义边界文档，明确 effect、computed、root、cleanup、mount、error boundary、transition 与 Solid 的差异。
- test: 补充 cleanup LIFO、effect 重跑清理、嵌套 owner dispose、onMount dispose 跳过、无 owner warning、error boundary、transition 边界测试。

## 1.1.8

- feat: 新增 `isStore`、`isReadonlyStore`、`raw`、`storeVersion` 正式 Store 辅助 API，替代 `__raw/__isStore/__version__` 字符串约定。
- feat: `createReadonly` 支持 `strictReadonly`，只读写入、删除和数组变异可升级为 `TypeError`。
- fix: `unwrap/snapshot` 仅解包 plain object/array，支持 enumerable symbol key，保留 Date/Map/Set/class instance 边界。
- docs: 明确 Store 代理边界、raw mutation 不触发更新、readonly 运行时行为和快照边界。
- test: 补充 strict readonly、raw/store helper、symbol snapshot 和非 plain object 边界测试。

## 1.1.7

- feat: 新增稳定 Devtools 事件协议、`getDevtoolsSnapshot` / `devtoolsSnapshot` 响应式图快照。
- feat: `createSignal`、effect/memo/watch、root/scope、resource、store、bindList 支持 `debugName` / `name`。
- feat: 记录 source update、dependency add/remove、computation run/dispose/error、store/resource/list 等关键调试事件。
- fix: 错误事件携带 owner path 和 computation 摘要，便于定位业务回调来源。
- test: 补充 devtools 协议、graph snapshot、store/resource/list 事件和错误 owner path 回归测试。

## 1.1.6

- refactor: 源码按功能域拆分为 `core`、`store`、`async`、`dom`、`jsx`、`devtools`、`types`，建立内部类型边界。
- refactor: `src/index.ts` 收敛为单入口 re-export。
- test: 按模块划分的新增单元测试，覆盖 core runtime、store proxy、resource、DOM bindings、keyed list、JSX/template、devtools hook。
- test: 新增 jsdom 最小测试声明，支持 DOM/JSX 测试在当前 TS 配置下通过。

## 1.1.5

- feat: TypeScript 类型补全，完善类型契约。

## 1.1.4

- fixed: `bindList` / `For` keyed 列表复用项通知精度
- test: keyed 列表 itemAccessor 通知精度测试

## 1.1.3

- fixed: `bindList` / `For` keyed 列表精准局部更新
- fixed: `queueTask` Promise warning
- test: keyed 列表 DOM mutation 精度测试

## 1.1.2

- refactor: 把原生JavaScript 代码转换为 TypeScript 代码，建立初步类型边界。
