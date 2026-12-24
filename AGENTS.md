# Test Renderer for React

`test-renderer` is a lightweight React 19 test renderer built on `react-reconciler`.

Use Bun for repository scripts.

Core commands:

- `bun run build`
- `bun run typecheck`
- `bun run test`
- `bun run validate`

Project docs:

- [Project Overview](./docs/agents/project-overview.md)
- [Architecture](./docs/agents/architecture.md)
- [Reconciler Types](./docs/agents/reconciler-types.md)
- [Development Conventions](./docs/agents/development-conventions.md)
- [Commands](./docs/agents/commands.md)
- [Versioning](./docs/versioning.md)

Lint:

- Before you finish a task, run `bun run lint` from the repository root. Repair all new reports.
- Do not turn off rules, and do not add disable comments. If a rule is wrong for the code, stop and explain why.
- Do not delete a comment only to pass lint. First move its information to a name, a type or a test. If this is not possible, ask.
- Do not run `oxlint --suppress-all`, although Oxlint suggests it. Do not add entries to `oxlint-suppressions.json`, and do not increase its numbers.
- If you repair old reports, run `bunx oxlint --prune-suppressions`, then run `bun run lint` again.
- If you rename a file, change its path in `oxlint-suppressions.json`.

PR draft workflow:

- Keep `PR.md` at the repository root aligned with the current branch diff relative to `origin/main`, using the structure from `.github/pull_request_template.md`.
- Do not commit or mention `PR.md` in the pull request description.

Release workflow:

- Always update `CHANGELOG.md` before cutting a release.
