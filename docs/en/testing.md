# Testing and Verification

Source tests are organized by feature domain and match the `src/` directory:

| Directory          | Coverage                                                 |
| ------------------ | -------------------------------------------------------- |
| `tests/core/`      | runtime, scheduling, owners, lifecycle, error boundaries |
| `tests/store/`     | store proxies, readonly, snapshot, raw                   |
| `tests/async/`     | resources, races, abort, error state                     |
| `tests/dom/`       | DOM insertion, bindings, keyed lists                     |
| `tests/jsx/`       | JSX runtime, tagged templates, SVG                       |
| `tests/devtools/`  | devtools hook, event protocol, graph snapshots           |
| `tests/types/`     | public TypeScript type contracts                         |
| `tests/packaging/` | package exports, CDN paths, tree-shaking                 |
| `tests/docs/`      | README/docs example smoke tests                          |
| `tests/utils/`     | debounce and throttle utilities                          |

## Local and CI

Unified verification entry:

```bash
npm run verify
```

This command runs the following in order:

```bash
npm run check
npm run build
npm run test
```

Before publishing, `npm run verify` should pass at minimum. If you only need to verify newly added behavior for a specific version, run the focused tests in the corresponding directory first, then run the full verification command.
