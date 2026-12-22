# Architecture

Key files:

- `src/index.ts` is the public entry point and exports `createRoot` and the other public APIs.
- `src/renderer.ts` creates renderer roots and coordinates public rendering APIs.
- `src/reconciler/` defines the `react-reconciler` host config, split into functional slices.
- `src/test-instance.ts` defines `TestInstance`, the main wrapper around rendered host nodes: host
  elements, the root container and portal containers.
  `TestInstance.getInternalNode` and `resolveInternalNode` map a `TestInstance` (or a ref value)
  back to its `InternalNode`.
- `src/portal.ts` defines `createPortal`. It accepts only portal containers for now, and hands
  React the portal container itself as the portal's `containerInfo`, so the container methods in
  `mutation.ts` treat a portal like the root container. `getRootHostContext` in `core.ts` records
  the `InternalRoot` being rendered, binds a portal container with no root yet to it, rejects a
  portal into another root's container, and puts the resolved root in `HostContext.root`. Portal
  children's `parent` is the container (the host tree), not the component that rendered the
  portal.
- `src/container.ts` defines the portal container API: `createContainer`, `attachContainer` and
  `detachContainer`, with argument resolution and the parent and index checks. A portal container
  is a `Container` like the root container, but its `root` is `null` until it's first attached or
  rendered into (`bindContainerToRoot`, called from `attachContainer` and `getRootHostContext`);
  it keeps that root afterwards. The tree operations (`attachContainerToParent`,
  `detachContainerFromParent`) live in `reconciler/utils.ts`, and so does `markRootUnmounted`,
  which `root.unmount()` calls to flag the `InternalRoot` as unmounted and detach its attached
  containers. The tree is made of managed views (elements and text React renders) and unmanaged
  views (`root.container` and portal containers). Attached containers come after the parent's own
  React children, and they don't nest, so a portal container holds only portal children. Not
  nesting is a deliberate restriction of the public API, not a limit of the tree code: tree
  operations, queries and `toJSON` already handle a container under a container. Lifting it would
  mean binding a whole tree of containers to a root at once (a container's parent could then have
  no root), and would not be a breaking change.
- `src/flush-sync.ts` defines `flushSync` on top of the reconciler's `flushSyncFromReconciler`,
  logging the same error as `react-dom` when it's called during a render or commit.
- `src/to-json.ts` serializes rendered output into the snapshot-friendly JSON format. The root
  container renders as `<>{...}</>` (empty `type` and `props`) and a portal container renders like
  an element. Containers are never hidden: they are not React instances. `TestInstance.props`
  returns a fresh object for the root container, so writes to it can't leak into later reads.
- `src/query-all.ts` contains tree traversal helpers used for querying. `queryAll` collects matching
  descendants before testing the element itself, but returns the element first, so results stay in
  tree order (an element before its descendants). With `matchDeepestOnly`, an element is only
  included when none of its descendants match.
- `src/performance.ts` contains optional performance instrumentation.

## Keeping containers open for expansion

The container API is meant to grow: nesting, portals straight into elements or `root.container`,
or other kinds of unmanaged views may come later. Today's portal container is one kind of
container, not the final shape. Keep the public surface generic, so that expansion stays a
non-breaking change:

- Function names stay generic (`createContainer`, `attachContainer`, `detachContainer`). Don't
  bake a container kind into an exported name, such as `createPortalContainer`.
- Containers are typed as `TestInstance`. Don't export a container type or a type per kind.
- "Portal container" is a term of the docs, JSDoc and error messages only, so it can be renamed
  or joined by other terms without a breaking change. Internal names (`isPortalContainer`,
  `createPortalContainer`) follow the term but aren't exported.
- Word restrictions as current limits ("for now"), not as guarantees users could rely on. A
  documented guarantee, such as "a container holds only portal children", turns lifting the
  restriction into a behavior change.
- Lifting a restriction (a call that threw starts working) is a minor change. Adding one, or
  changing order, binding or lifecycle rules for calls that already work, is breaking. Before
  changing the container API, check which side of that line the change falls on.

## Host config slices

What each host config method is for is documented in the upstream
[`react-reconciler` README](https://github.com/facebook/react/blob/main/packages/react-reconciler/README.md);
it is not copied into the code. React's own renderers are useful references for how a method should
behave:
[`react-test-renderer`](https://github.com/facebook/react/blob/main/packages/react-test-renderer/src/ReactFiberConfigTestHost.js),
[`react-noop-renderer`](https://github.com/facebook/react/blob/main/packages/react-noop-renderer/src/createReactNoop.js)
and [React Native Fabric](https://github.com/facebook/react/blob/main/packages/react-native-renderer/src/ReactFiberConfigFabric.js).

`src/reconciler/index.ts` composes the slices into a single host config and creates `TestReconciler`.
Each slice is checked with `satisfies Partial<TestHostConfig>`, so a misplaced or misspelled method
fails typecheck; a method missing across all slices is caught where `index.ts` assigns the composed
object to `TestHostConfig`.

- `types.ts` holds every host type, including `TestHostConfig` (the `@types/react-reconciler` config).
  React's container type is `Container`: the root container, or the portal container a portal
  renders into. `InternalNode` is a node in a parent's `children`: an element, a text node or a
  container. See [Reconciler Types](./reconciler-types.md) for known gaps and casts.
  - `InternalRoot` is the private state of one root created by `createRoot`: its root `container`,
    its `config` (`RootConfig`, the `RootOptions` the host config reads), `isUnmounted`, and the
    `attachedContainers` that `root.unmount()` detaches. `createInternalRoot` creates it and
    `getRoot` resolves a node to it. Every `Instance` and `TextInstance` has a `root`, a `Container`
    has one when it is the root container or a portal container that has been bound, and
    `HostContext.root` carries it through the render phase, so `createInstance` and
    `createTextInstance` read it instead of resolving it from the container React passes. Config
    is read through `node.root.config`; containers have no config of their own.
  - The root container is the `Container` whose `root.container` is itself (`isRootContainer`); a
    portal container is any other `Container` (`isPortalContainer`).
- `utils.ts` holds the low-level tree helpers (`appendChildToParent`, `insertBeforeChild`,
  `removeChildFromParent`, `formatInstanceType`), `deepEqual`, and `nodeToInstanceMap`, the
  public-node registry mapping nodes handed to user code (`TestInstance`, ref values, scope
  instances) back to host instances. It also keeps the child order of a parent (own React children,
  then attached portal containers), the portal container operations, the creation and unmounting
  of an `InternalRoot`.
  - `appendChildToParent` and `insertBeforeChild` move a child that is already in the parent:
    React uses `insertBefore` for reordering as well as insertion.
  - React calls `removeChild` only for the top-level removed node, so `removeChildFromParent`
    detaches just that node and leaves the rest of the subtree to garbage collection. Containers
    attached inside the removed subtree stay attached, and `attachContainer` accepts a removed
    parent: the container is tracked in `root.attachedContainers` and unreachable from the root.
    Rejecting it would break a native-list stand-in: `flushSync` commits every root, so it can
    remove the stand-in's own view while the stand-in is still attaching cells to it. A native view
    accepts subviews after it leaves the hierarchy too.
    Such containers, and the removed element above them, stay referenced in
    `root.attachedContainers` until `root.unmount()`. Tests are short-lived, so this is accepted:
    dropping them on delete would mean walking the removed subtree.
  - `deepEqual` treats any two functions as equal: props carry a fresh inline callback every
    render, and callback identity is not rendered content. It uses plain loops instead of
    `Array.prototype.every` because it recurses once per value in the compared trees.
- `core.ts` covers renderer flags, commit lifecycle hooks, node/scope lookups, and the render-phase
  methods for instance creation, host context and public instances. `injectIntoDevToolsOnlyFields`
  groups the fields only `injectIntoDevTools` reads (see [Reconciler Types](./reconciler-types.md)).
- `mutation.ts` covers commit-phase tree mutations, updates and hiding/unhiding.
- `scheduling.ts` covers update priorities, event metadata, timeouts and microtasks.
- `suspense.ts` covers suspending a commit. Nothing loads in a test renderer, so no commit is ever
  suspended. It includes the view-transition-eligibility stubs (`suspendOnActiveViewTransition`)
  React calls during commit unconditionally, regardless of whether `<ViewTransition>` is used.
- `misc.ts` covers the host transition context and the form/post-paint callbacks that don't fall
  under any of the above and have no behavior in a test renderer. `bindToConsole` (used for
  console calls React replays later, e.g. from Server Components) drops the environment badge:
  there is no DevTools console to style it.
- `fragment-refs.ts` covers fragment refs (React >= 19.3). A `FragmentInstance` only tracks the host
  children currently rendered inside the fragment; the DOM fragment instance API (`focus`,
  `addEventListener`, `getClientRects`, ...) is intentionally not implemented, and the tests in
  `fragment-ref.test.tsx` are smoke tests that rendering with fragment refs does not crash.
- `view-transitions.ts` covers `<ViewTransition>` (React >= 19.3). See
  [View transitions](#view-transitions).

When changing renderer behavior, start with `src/renderer.ts` and the relevant `src/reconciler/` slice.

When changing output shape or snapshot behavior, check `src/test-instance.ts` and `src/to-json.ts`.

## Validation callbacks

The `validateElement` and `validateText` root options run in `createInstance` and
`createTextInstance` (`core.ts`), and in `commitUpdate` and `commitTextUpdate` (`mutation.ts`).

- They run on creation, not when a child is attached: the component stack then starts at the
  rejected node, and initial errors are thrown before anything is committed. A host element's
  parent can't change without recreating it, so no nesting error is missed.
- On updates they run before anything on the instance changes, so a rejected update leaves the old
  state. `validateElement` gets React's props, not those from `transformHiddenInstanceProps`.
- `parentType` comes from `HostContext` on creation, because the node has no parent yet, and from
  the instance's `parent` on updates (`getParentType` in `utils.ts`), because React passes no host
  context to commit methods. Both must give the same value for the same node.
- `HostContext.isRoot` marks the root, where `parentType` is `null`. Don't compare type names
  instead: an element or a portal container can also be called `ROOT`, the name the built-in text
  error shows for the root.

## View transitions

There is nothing to paint, so naming is a no-op and `wasInstanceInViewport` is always `true`.
There is no real geometry to measure either, so `measureInstance` / `measureClonedInstance`
snapshot an instance's rendered content instead (via `instanceToJson`), and `hasInstanceChanged`
compares two such snapshots with `deepEqual` rather than bounding boxes. An instance whose subtree
re-rendered to the same output (for example one inside a `<ViewTransition>` measured only because
a sibling changed in the same commit) is therefore not reported as changed; otherwise `onUpdate`
would fire for every `<ViewTransition>` a commit touches.

`startViewTransition` is called once per view-transition-eligible commit:

- It returns a running transition instead of `null`. Returning `null` (as `react-test-renderer`
  does) makes React skip `onEnter` / `onUpdate` / `onExit` entirely.
- The transition completes on a microtask, not synchronously. Real animations are asynchronous,
  and an instant synchronous completion confuses React's bookkeeping: it looks like a `flushSync`
  interrupted a transition that was still preparing (React then warns on the next plain update;
  see `view-transition-warning.test.tsx`).
- The microtask runs the real commit phases, including `flushAfterMutationEffects`, the phase where
  React measures instances and decides whether to fire `onEnter` / `onUpdate`. It must also call
  `flushPassiveEffects` itself: once completion is deferred to a microtask, React's follow-up
  scheduling no longer flushes passive effects.
- `onEnter` / `onUpdate` / `onExit` therefore fire like they would for an animation that finishes
  instantly. Unlike `react-test-renderer`, the transition is real.
- `_onSuspend` is unused: nothing loads or decodes, so there is never a reason to suspend a
  transition. React passes `_onSuspend` and `onFinish` in development and profiling builds and
  `null` in production.

A later synchronous commit can interrupt a running transition before its microtask runs. React
then calls `stopViewTransition` and flushes the commit itself, so the microtask skips flushing
again, while `finished` still resolves so a listener added with
`addViewTransitionFinishedListener` does not hang. No test currently drives `stopViewTransition`
through React (the existing interruption test never reaches it, since same-state updates are
coalesced before commit), so this path is only covered by a unit test calling the host config
directly.

`view-transition-warning.test.tsx` lives in its own file on purpose: React logs the "flushSync
update cancelled a View Transition" warning only once per module instance, and Jest gives each
test file, not each test, a fresh module registry. Next to the other view transition tests, an
earlier test would consume the warning and the assertion would pass no matter what.
