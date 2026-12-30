# Development Conventions

- Use strict TypeScript.
- Tests live in `src/__tests__/`.
- Project tests use `jest` with `ts-jest`.
- Linting uses Oxlint with the `node` preset of
  [`@callstack/oxlint-preset`](https://github.com/callstack/oxlint-preset) (`oxlint.config.ts`).
  Rules that need types run through `tsrs`.
- In `src/**`, write to the console only through `src/logger.ts`. Files in `scripts/**` can use
  `console`.
- Formatting and import order use `oxfmt` through package scripts.
- No code comments in `src/**` (tests included) and `scripts/**`, enforced by the
  `no-excuses/no-comments` rule of
  [`oxlint-plugin-no-excuses`](https://github.com/mdjastrzebski/oxlint-plugin-no-excuses). Allowed
  exceptions:
  - JSDoc (`/** ... */`) on the public API: anything exported from `src/index.ts`, its members (not
    `private` or `#private`), and types in the same file that its signatures use. JSDoc is allowed
    there, never required.
  - Tool directives. Those that suppress a check, such as `oxlint-disable-next-line` or
    `@ts-expect-error`, need a reason in the same comment: `-- <reason>`.
  - Comments with a link to an issue, a pull request or an RFC, and license headers.
- Express intent in code instead: names, small helpers or constants, and test names. Put
  non-obvious, renderer-specific reasoning in `docs/agents/`.
- Disable a lint rule with `// oxlint-disable-next-line <rule> -- <reason>`. Name the rule, and do
  not use a bare `oxlint-disable`, because it also hides the comment rule. Unused disable directives
  fail lint.

## Dependency overrides

- `glob` and `minimatch` have `overrides` in `package.json`, because Jest 30 and `test-exclude` do
  not allow the versions without known vulnerabilities. Remove each override when `bun audit` stays
  clean without it.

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
