# Commands

Use Bun to run repository scripts.

- `bun run build` builds the package with `tsdown` into `dist/`.
- `bun run dev` runs the build in watch mode.
- `bun run typecheck` runs `tsc` for `src` and for `scripts`.
- `bun run test` runs the Jest test suite.
- `bun run test:ci` runs tests with coverage.
- `bun run lint` runs Oxlint, with type-aware rules.
- `bun run format` writes formatting changes and sorts imports with `oxfmt`.
- `bun run format:check` checks formatting and import order with `oxfmt`.
- `bun run check:dist` loads the built package through its `exports` map with plain Node (ESM and
  CJS, by self-referencing the package name), outside Jest and bundlers, to catch output that only
  resolves in tooling (e.g. extensionless subpath imports in ESM). Run `bun run build` first.
- `bun run validate` runs typecheck, test, lint, and formatting checks.
- `bun run validate:fix` runs formatting and lint fixes, then typecheck and tests.
