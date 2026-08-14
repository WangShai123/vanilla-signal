# 测试与验证

源码测试按功能域组织，和 `src/` 目录保持一致：

| 目录               | 覆盖内容                                 |
| ------------------ | ---------------------------------------- |
| `tests/core/`      | runtime、调度、owner、生命周期、错误边界 |
| `tests/store/`     | store proxy、readonly、snapshot、raw     |
| `tests/async/`     | resource、竞态、abort、错误状态          |
| `tests/dom/`       | DOM 插入、绑定、keyed list               |
| `tests/jsx/`       | JSX runtime、tagged template、SVG        |
| `tests/devtools/`  | devtools hook、事件协议、图快照          |
| `tests/types/`     | public TypeScript 类型契约               |
| `tests/packaging/` | package exports、CDN 路径、tree-shaking  |
| `tests/docs/`      | README/docs 示例 smoke test              |
| `tests/utils/`     | 防抖、节流工具集                         |

## 本地与 CI

统一验证入口：

```bash
npm run verify
```

该命令会依次执行：

```bash
npm run check
npm run build
npm run test
```

发布前应至少跑通 `npm run verify`。如果只验证某个版本的新增行为，可以先跑对应目录下的 focused test，再跑完整验证命令。
