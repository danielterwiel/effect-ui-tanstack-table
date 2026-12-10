# Upstream

| | |
| --- | --- |
| Package | `@tanstack/react-table` |
| Repository | https://github.com/TanStack/table |
| Version | 9.3.1 |
| Tag | `@tanstack/react-table@9.3.1` |
| Commit | `95c4768496c07b45b1e65d8e33c3291ac66eae9b` |
| Licence | MIT |
| Fetched on | 2026-12-08 |

The framework-neutral core is a dependency, not a copy: `@tanstack/table-core` 9.3.1 (the version `@tanstack/react-table` 9.3.1 depends on) and `@tanstack/store` (the framework-neutral part of `@tanstack/react-store`, which the React package uses for its atoms). The core is pinned exactly; the store has the core's own range, `^0.11.2`, so that a project gets one copy, and the lockfile holds 0.11.3.

## What was taken

| From upstream | To here | How |
| --- | --- | --- |
| `packages/react-table/tests/` at the commit above (six test files and `test-setup.ts`) | `upstream/tests/` | byte-identical, never edited |
| `LICENSE` | `upstream/LICENSE` and the top of `LICENSE` | byte-identical |

No source file of upstream was copied. `src/` was written for this repository after reading `packages/react-table/src/` (`useTable.ts`, `Subscribe.ts`, `FlexRender.tsx`, `reactivity.ts`).

## How to check the copy

```sh
git clone --depth 1 --branch "@tanstack/react-table@9.3.1" https://github.com/TanStack/table .cache/upstream
diff -r .cache/upstream/packages/react-table/tests upstream/tests
diff .cache/upstream/LICENSE upstream/LICENSE
for name in useTable adapterReactivity expandedAutoResetLoop ssr; do diff upstream/tests/$name.test.tsx test/tests/$name.test.tsx; done
```

The last line shows that the four ported test files are the originals, byte for byte: what differs is what their imports resolve to (`vitest.config.ts`, `test-support/`).
