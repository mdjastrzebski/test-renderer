# Dependency Updates

Choices for dependency update runs. Keep this file current when a cap or group changes.

## Structural groups

| Group      | Packages                                                               | Risk | Notes                                                                                                           |
| ---------- | ---------------------------------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------- |
| React      | `react`, `react-reconciler`, `@types/react`, `@types/react-reconciler` | high | A new React or `react-reconciler` minor starts a new compatibility line. Follow [Versioning](../versioning.md). |
| TypeScript | `typescript`                                                           | high | `ts-jest` must support the target version                                                                       |

## Maintenance

Default delivery is draft PRs.

| Group      | Separate PR from | Additional checks                                                         |
| ---------- | ---------------- | ------------------------------------------------------------------------- |
| React      | minor            | Run typecheck and tests against each React version in the CI matrix       |
| TypeScript | minor            | Compare the public types in `dist/index.d.ts` before and after the update |

## Caps

| Package       | Cap      | Reason               | End condition                                   |
| ------------- | -------- | -------------------- | ----------------------------------------------- |
| `typescript`  | `~6.0.3` | `ts-jest` needs `<7` | `ts-jest` supports the newer TypeScript version |
| `@types/node` | `^24`    | `.nvmrc` has Node 24 | `.nvmrc` moves to a newer Node major            |
