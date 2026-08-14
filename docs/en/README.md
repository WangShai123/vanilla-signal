# vanilla-signal Documentation

The current documentation is organized around the 1.1.6 source structure, while keeping `vanilla-signal` as a single-package import entry.

## Quick Links

- [Getting Started](./getting-started.md)
- [Source Structure](./architecture.md)
- [API Reference](./api-reference.md)
- [Testing and Verification](./testing.md)
- [Solid-like Semantics Boundary](./core/solid-like.md)

## Read by Module

| Module   | Source Directory | Documentation                            |
| -------- | ---------------- | ---------------------------------------- |
| Core     | `src/core/`      | [core/index.md](./core/index.md)         |
| Store    | `src/store/`     | [store/index.md](./store/index.md)       |
| Async    | `src/async/`     | [async/index.md](./async/index.md)       |
| DOM      | `src/dom/`       | [dom/index.md](./dom/index.md)           |
| JSX      | `src/jsx/`       | [jsx/index.md](./jsx/index.md)           |
| Devtools | `src/devtools/`  | [devtools/index.md](./devtools/index.md) |
| Types    | `src/types/`     | [types/index.md](./types/index.md)       |
| Utils    | `src/utils/`     | [utils/index.md](./utils/index.md)       |

## Maintenance Rules

- Documentation examples should import from the package entry by default: `import { createSignal } from 'vanilla-signal'`.
- Module documentation describes public APIs, usage scenarios, and module boundaries. Internal implementation details are not exposed as user contracts.
- `src/index.ts` is the only public API entry. The directory split is a source-maintenance structure and does not require users to import from subpaths.
