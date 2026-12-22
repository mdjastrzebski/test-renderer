# Changelog

All notable changes to `test-renderer` are documented in this file.

## Unreleased

### Features

- `validateElement` and `validateText` root options, with `ValidateElement`, `ValidateText`, `ElementInfo` and `TextInfo` types, to reject a host element or a text node when React creates or updates it

### Deprecations

- `publicTextComponentTypes` root option: it keeps working, but to customize the error message, use `validateText` instead of `textComponentTypes`

## [1.3.3](https://github.com/mdjastrzebski/test-renderer/compare/v1.3.2...v1.3.3) (2026-12-07)

### Features

- `createPortal`, portal containers (`createContainer`, `attachContainer`, `detachContainer`) and `flushSync` ([#65](https://github.com/mdjastrzebski/test-renderer/issues/65)) ([4599c59](https://github.com/mdjastrzebski/test-renderer/commit/4599c596e9eeaf9b8e12729c82f61f7fb9024c15))

## [1.3.2](https://github.com/mdjastrzebski/test-renderer/compare/v1.3.1...v1.3.2) (2026-12-02)

### Features

- `createRefValue` root option to customize host element ref values, and `TestInstance.refValue` ([#62](https://github.com/mdjastrzebski/test-renderer/issues/62)) ([b5f87c5](https://github.com/mdjastrzebski/test-renderer/commit/b5f87c54ac543bb000c8167c9a72401514fc4c82))

### Other Changes

- Declared `engines.node >= 22`

### Documentation

- Documented that `unstable_fiber` may be stale

## [1.3.1](https://github.com/mdjastrzebski/test-renderer/compare/v1.3.0...v1.3.1) (2026-10-12)

### Bug Fixes

- Resolve `react-reconciler/constants` in the ESM build ([#60](https://github.com/mdjastrzebski/test-renderer/issues/60)) ([fa216e6](https://github.com/mdjastrzebski/test-renderer/commit/fa216e6cf9fa7f82390350a7260785b83d91c29d))

### Dependency Upgrades

- Updated `@types/react-reconciler` to `~0.34` ([#59](https://github.com/mdjastrzebski/test-renderer/issues/59))

## [1.3.0](https://github.com/mdjastrzebski/test-renderer/compare/v1.2.0...v1.3.0) (2026-09-17)

### Features

- React 19.3 support ([#56](https://github.com/mdjastrzebski/test-renderer/issues/56)) ([1886ec5](https://github.com/mdjastrzebski/test-renderer/commit/1886ec57bf5c98ddc1f772b1a17db899e22089bc))
- `1.3.x` is now the preferred compatibility line for React `19.3`
- Updated bundled `react-reconciler` to `~0.34.0`
- Added support coverage for React 19.3 features relevant to `test-renderer`, including fragment refs and `<ViewTransition>`

## [1.2.0](https://github.com/mdjastrzebski/test-renderer/compare/v1.1.0...v1.2.0) (2026-04-16)

### Features

- React 19.2 support ([#52](https://github.com/mdjastrzebski/test-renderer/issues/52)) ([17874e2](https://github.com/mdjastrzebski/test-renderer/commit/17874e2ca312d50534013537eac3114a4fb8b1ee))
- `1.2.x` is now the preferred compatibility line for React `19.2`
- Updated bundled `react-reconciler` to `~0.33.0`
- Added support coverage for React 19.2 features relevant to `test-renderer`, including `<Activity>` and `useEffectEvent`

## [1.1.0](https://github.com/mdjastrzebski/test-renderer/compare/v1.0.0...v1.1.0) (2026-04-16)

### Features

- React 19.1 support ([#51](https://github.com/mdjastrzebski/test-renderer/issues/51)) ([14a1726](https://github.com/mdjastrzebski/test-renderer/commit/14a172635326f8601eb9629a60e6374d514a340f))
- `1.1.x` is now the preferred compatibility line for React `19.1`
- Updated bundled `react-reconciler` to `~0.32.0`
- Covers React 19.1 additions relevant to `test-renderer`, including Owner Stack support and the CSS-selector-safe `useId()` format

## [1.0.0](https://github.com/mdjastrzebski/test-renderer/compare/v0.16.0...v1.0.0) (2026-04-16)

### Features

- Stable `1.x` release line for `test-renderer`
- Established the React 19 compatibility-line versioning model for `1.x`
- Added versioning documentation in [`docs/versioning.md`](./docs/versioning.md)

### Breaking Changes

- Removed the deprecated `HostElement` alias
  Migration: replace `HostElement` with `TestInstance`

### API Contract Updates

- `Root.render` remains `ReactElement`-only
- Fragments are supported because they are React elements
- Non-element root values like `null` or bare strings are not supported
- Unsupported root values now fail with a deliberate error instead of an incidental crash path

## Earlier Releases

For `0.x` release history, see the repository tags:

- [v0.16.0](https://github.com/mdjastrzebski/test-renderer/releases/tag/v0.16.0)
- [v0.15.0](https://github.com/mdjastrzebski/test-renderer/releases/tag/v0.15.0)
- [v0.14.0](https://github.com/mdjastrzebski/test-renderer/releases/tag/v0.14.0)
- and earlier tags in the [releases list](https://github.com/mdjastrzebski/test-renderer/tags)
