# Changelog

All notable changes to `test-renderer` are documented in this file.

## Unreleased

### Features

- `createPortal` renders into portal containers (for now, only portal containers: to render into an element or `root.container`, attach a portal container to it). Portal content is part of the root's tree: its `parent` is the target
- `flushSync` commits updates synchronously, also inside `act()`
- `createContainer(type, props?)` creates portal containers: native views that hold React content, which test code attaches, moves and detaches with `attachContainer(container, parent, index?)` and `detachContainer(container)`. A container needs no root: it joins one when it's first attached or rendered into. For now, containers attach to elements or `root.container`, not to other containers. Like `root.container`, a portal container is a `TestInstance` with no fiber, and once attached it shows up in the tree like an element. Existing types and APIs don't change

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
