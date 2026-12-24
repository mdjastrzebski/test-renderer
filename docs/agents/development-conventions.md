# Development Conventions

- Use strict TypeScript.
- Tests live in `src/__tests__/`.
- Project tests use `jest` with `ts-jest`.
- Linting uses Oxlint (`.oxlintrc.json`). Rules that need types run through `oxlint-tsgolint`, for
  `src/**` only.
- Formatting and import order use `oxfmt` through package scripts.
- No code comments in `src/**` (tests included) and `scripts/**`. Lint does not check this now.
  Allowed exceptions:
  - JSDoc (`/** ... */`) directly before a public declaration: anything exported from
    `src/index.ts`, its public members (not `private`, `protected` or `#private`), and the export
    statements in `src/index.ts`. JSDoc is allowed there, never required.
  - Tool directives that Oxlint or TypeScript read: `oxlint-disable` comments, `@ts-expect-error`,
    `@ts-ignore`, `@ts-nocheck`, `@ts-check`, and `/// <reference ... />` at the top of a file.
- Express intent in code instead: names, small helpers or constants, and test names. Put
  non-obvious, renderer-specific reasoning in `docs/agents/`.
- Disable a lint rule with `// oxlint-disable-next-line <rule> -- <reason>`. Name the rule, and do
  not use a bare `oxlint-disable`. Unused disable directives fail lint.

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
