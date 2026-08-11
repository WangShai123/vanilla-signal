# vanilla-signal 文档

`docs/` 是项目正式文档目录；`tutorial/` 只保存面向新手用户的视频教程脚本。

当前文档按 1.1.6 源码结构组织，入口仍保持 `vanilla-signal` 单包导入方式。

## 快速入口

- [快速开始](./getting-started.md)
- [源码结构](./architecture.md)
- [API 速查](./api-reference.md)
- [测试与验证](./testing.md)
- [Solid-like 语义边界](./core/solid-like.md)

## 按模块阅读

| 模块     | 源码目录        | 文档                                     |
| -------- | --------------- | ---------------------------------------- |
| Core     | `src/core/`     | [core/index.md](./core/index.md)         |
| Store    | `src/store/`    | [store/index.md](./store/index.md)       |
| Async    | `src/async/`    | [async/index.md](./async/index.md)       |
| DOM      | `src/dom/`      | [dom/index.md](./dom/index.md)           |
| JSX      | `src/jsx/`      | [jsx/index.md](./jsx/index.md)           |
| Devtools | `src/devtools/` | [devtools/index.md](./devtools/index.md) |
| Types    | `src/types/`    | [types/index.md](./types/index.md)       |
| Utils    | `src/utils/`    | [utils/index.md](./utils/index.md)       |

## 维护规则

- 文档示例优先从包入口导入：`import { createSignal } from 'vanilla-signal'`。
- 模块文档描述 public API、使用场景和模块边界，不暴露内部实现细节作为用户契约。
- `src/index.ts` 是 public API 唯一入口；目录拆分是源码维护结构，不要求用户从子路径导入。
