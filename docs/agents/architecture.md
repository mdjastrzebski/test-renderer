# Architecture

Key files:

- `src/index.ts` is the public entry point and exports `createRoot` and the other public APIs.
- `src/renderer.ts` creates renderer roots and coordinates public rendering APIs.
- `src/reconciler/` defines the `react-reconciler` host config, split into functional slices.
- `src/test-instance.ts` defines `TestInstance`, the main wrapper around rendered host nodes: host
  elements, the root container and native containers.
- `src/portal.ts` defines `createPortal`. It hands React one `PortalContainer` per target as the
  portal's `containerInfo`; the container methods in `mutation.ts` resolve it to the target and
  place portal children after the target's own children (`portalChildren` in `reconciler/utils.ts`
  tells the two groups apart). `getRootHostContext` in `core.ts` records the root being rendered
  and rejects a portal into another root's node. Portal children's `parent` is the target (the
  host tree), not the component that rendered the portal.
- `src/container.ts` defines the native container API: `createContainer`, `attachContainer` and
  `detachContainer`, with argument resolution and the parent and index checks. A native container
  is a `Container` like the root container, but it has no root until it's first attached or
  rendered into (`bindContainerToRoot`, called from `attachContainer` and `getRootHostContext`).
  The tree operations (`attachContainerToParent`, `detachContainerFromParent`) and the registries
  (`unmountedRoots`, `deletedInstances`, attached containers per root, detached by
  `markRootUnmounted` from `root.unmount()`) live in `reconciler/utils.ts`. Attached containers sit
  between the parent's own children and its portal children, and they don't nest.
- `src/flush-sync.ts` defines `flushSync` on top of the reconciler's `flushSyncFromReconciler`,
  logging the same error as `react-dom` when it's called during a render or commit.
- `src/to-json.ts` serializes rendered output into the snapshot-friendly JSON format.
- `src/query-all.ts` contains tree traversal helpers used for querying.
- `src/performance.ts` contains optional performance instrumentation.

## Host config slices

`src/reconciler/index.ts` composes the slices into a single host config and creates `TestReconciler`.
Each slice is checked with `satisfies Partial<TestHostConfig>`, so a misplaced or misspelled method
fails typecheck; a method missing across all slices is caught where `index.ts` assigns the composed
object to `TestHostConfig`.

- `types.ts` holds every host type, including `TestHostConfig` (the `@types/react-reconciler` config).
  React's container type is `HostContainer`: a root `Container`, or the `PortalContainer` of a
  portal target. See [Reconciler Types](./reconciler-types.md) for known gaps and casts.
- `utils.ts` holds the low-level tree helpers (`appendChildToParent`, `insertBeforeChild`,
  `removeChildFromParent`, `formatInstanceType`) and `nodeToInstanceMap`, the public-node registry
  used by `core.ts`. It also keeps the child order of a parent (own React children, then attached
  native containers, then portal children), the native container operations, and the registries
  of unmounted roots and deleted instances.
- `core.ts` covers renderer flags, commit lifecycle hooks, node/scope lookups, and the render-phase
  methods for instance creation, host context and public instances.
- `mutation.ts` covers commit-phase tree mutations, updates and hiding/unhiding.
- `scheduling.ts` covers update priorities, event metadata, timeouts and microtasks.
- `suspense.ts` covers suspending a commit, including the view-transition-eligibility stubs React
  calls unconditionally regardless of whether `<ViewTransition>` is used.
- `misc.ts` covers the host transition context and the form/post-paint callbacks that don't fall
  under any of the above and have no behavior in a test renderer.
- `fragment-refs.ts` covers fragment refs (React >= 19.3).
- `view-transitions.ts` covers `<ViewTransition>` (React >= 19.3). There is nothing to paint, so
  naming is a no-op and `wasInstanceInViewport` is always `true`. There is no real geometry to
  measure either, so `measureInstance` snapshots an instance's rendered content instead (via
  `instanceToJson`), and `hasInstanceChanged` compares two such snapshots rather than bounding
  boxes. Unlike `react-test-renderer`, `startViewTransition` returns a real running transition that completes on
  a microtask instead of an animation, so `onEnter` / `onUpdate` / `onExit` fire like they would
  for an animation that finishes instantly. A later synchronous commit can still interrupt it
  (`stopViewTransition`), in which case it resolves without re-flushing a commit React already
  flushed itself. No test currently exercises `stopViewTransition` itself (the existing
  interruption test never reaches it, since same-state updates are coalesced before commit), so
  this behavior is unverified.

When changing renderer behavior, start with `src/renderer.ts` and the relevant `src/reconciler/` slice.

When changing output shape or snapshot behavior, check `src/test-instance.ts` and `src/to-json.ts`.
