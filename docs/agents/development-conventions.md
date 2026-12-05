# Development Conventions

- Use strict TypeScript.
- Tests live in `src/__tests__/`.
- Project tests use `jest` with `ts-jest`.
- Linting uses ESLint.
- Formatting uses `oxfmt` through package scripts.
- No code comments in `src/**` (tests included) and `scripts/**`, enforced by the
  `local/no-comments` ESLint rule (`eslint-rules/no-comments.js`). Allowed exceptions:
  - JSDoc (`/** ... */`) directly before a public declaration: anything exported from
    `src/index.ts` (resolved with the type checker, not the `export` keyword), its public members
    (not `private`, `protected` or `#private`), and the export statements in `src/index.ts`. JSDoc is allowed there, never required.
  - Tool directives that ESLint or TypeScript actually read: `eslint-disable` / `eslint-enable`
    (block comments only), `eslint-disable-line` / `eslint-disable-next-line`, `@ts-expect-error`,
    `@ts-ignore`, `@ts-nocheck` and `@ts-check` (only before the first token of a file), and
    `/// <reference ... />` at the top of a file.
- Express intent in code instead: names, small helpers or constants, and test names. Put
  non-obvious, renderer-specific reasoning in `docs/agents/`.
- Disabling `local/no-comments` needs a non-empty reason:
  `// eslint-disable-next-line local/no-comments -- <reason>`. The `local/no-comments-disable-reason`
  rule enforces this for every disable form. Unused disable directives fail lint.
- Lint cannot catch a disable directive that also disables `local/no-comments-disable-reason` (e.g.
  `/* eslint-disable local/no-comments, local/no-comments-disable-reason */`) or a bare
  `/* eslint-disable */` / `// eslint-disable-line`, since it suppresses the report about itself.
  Such directives are forbidden by convention.

## Testing

- Test that Test Renderer is implemented correctly, not how React or `react-reconciler` behave. A
  test earns its place if it fails when our code (host config, renderer API, queries, JSON output)
  is wrong.
- Assert on what users see: the rendered tree, query results, JSON output, thrown errors, and
  callbacks reaching user code.
- Don't test React's own decisions, such as which host config methods it calls or when, how it
  batches or interrupts updates, or when it skips a view transition.
- Avoid setups that depend on React's internal scheduling, such as microtask ordering between
  commit phases. Only the performance tests should assert on performance marks.
- If host config behavior can't be reached reliably through public React APIs, call the host
  config method directly in a unit test.
- Before keeping a new test, break the code it covers and check that the test fails.
