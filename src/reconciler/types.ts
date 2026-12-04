import type ReactReconciler from "react-reconciler";
import type { Fiber } from "react-reconciler";

import type { Tag } from "../constants";
import type { TestInstance } from "../test-instance";
import type { JsonElement } from "../to-json";

export type Type = string;
export type Props = Record<string, unknown>;
export type TransformHiddenInstanceProps = (input: { props: Props; type: Type }) => Props;

export type CreateRefValue = (instance: TestInstance) => object | null | undefined;

export type ReconcilerConfig = {
  textComponentTypes?: string[];
  publicTextComponentTypes?: string[];
  transformHiddenInstanceProps?: TransformHiddenInstanceProps;
  createRefValue?: CreateRefValue;
};

/**
 * A native view that holds React-managed views.
 *
 * The root container is the one React renders into: its `rootContainer` is itself, its `type` is
 * `''` and it has no parent. Other (native) containers are created by `createContainer` and
 * attached under a host node by test code. React never creates or moves them, and its content
 * reaches them only through portals.
 *
 * A native container starts without a root (`rootContainer` is `null`). It joins one the first
 * time it is attached, or the first time React renders a portal into it, and never changes root
 * after that. Until then it is empty and detached.
 */
export type Container = {
  tag: typeof Tag.Container;
  type: string;
  props: Props;
  parent: Container | Instance | null;
  children: Array<HostNode>;
  rootContainer: Container | null;
  isHidden: false;
  config: ReconcilerConfig;
};

/** A node in a parent's `children`: a React element, a text node, or an attached container. */
export type HostNode = Instance | TextInstance | Container;

/**
 * What `createPortal` hands React as the portal's `containerInfo`. React also passes it as
 * `rootContainer` to every host element created inside the portal, so it carries the config of
 * the root the target belongs to. Container methods called with it change `target.children`.
 *
 * There is one per target, so re-rendering a portal keeps the same `containerInfo` and React does
 * not remount its content. For a native container that has no root yet, `rootContainer` is `null`
 * until React enters the portal (see `getRootHostContext`).
 */
export type PortalContainer = {
  tag: typeof Tag.PortalContainer;
  target: Container | Instance;
  rootContainer: Container | null;
  config: ReconcilerConfig;
};

/** Any `containerInfo` React passes to the host config: a root or a portal target. */
export type HostContainer = Container | PortalContainer;

export type Instance = {
  tag: typeof Tag.Instance;
  type: string;
  props: Props;
  propsBeforeHiding: Props | null;
  children: Array<HostNode>;
  parent: Container | Instance | null;
  rootContainer: Container;
  isHidden: boolean;
  unstable_fiber: Fiber;
};

export type FormInstance = Instance;

export type TextInstance = {
  tag: typeof Tag.Text;
  text: string;
  parent: Container | Instance | null;
  rootContainer: Container;
  isHidden: boolean;
};

export type ActivityInstance = object;
export type SuspenseInstance = object;
export type SuspendedState = unknown;
export type HydratableInstance = object;
export type PublicInstance = object | null;
export type ChildSet = unknown;
export type TimeoutHandle = unknown;
export type NoTimeout = unknown;
export type TransitionStatus = unknown;
export type RendererInspectionConfig = null;
export type FormStateMarkerInstance = object;
export type HoistableRoot = object;
export type Resource = object;

export type HostContext = {
  type: string;
  isInsideText: boolean;
  config: ReconcilerConfig;
};

/**
 * Host representation of a React Fragment ref (React >= 19.3).
 *
 * It tracks the host children currently rendered inside the fragment, so that fragment refs
 * can be observed in tests. The public API of DOM fragment instances (`focus`,
 * `addEventListener`, `getClientRects`, ...) is intentionally not implemented.
 */
export type FragmentInstance = {
  children: Array<Instance | TextInstance>;
  unstable_fiber: Fiber;
};

/**
 * There is no real geometry to measure in a test renderer, so an instance measurement is a
 * snapshot of its rendered content instead (the same shape `instanceToJson` produces). Comparing
 * two snapshots is how `hasInstanceChanged` tells an instance that actually changed apart from
 * one that was merely inside a subtree React re-rendered for an unrelated reason.
 */
export type InstanceMeasurement = JsonElement | null;

/**
 * A running `<ViewTransition>`.
 *
 * There is nothing to animate in a test renderer, so `startViewTransition` completes the
 * transition on a microtask instead of waiting on a real animation. `finished` is what
 * `addViewTransitionFinishedListener` observes; `stopped` lets `stopViewTransition` (called by
 * React when a later sync commit interrupts this transition) skip a flush React has already
 * performed itself, without leaving `finished` unresolved.
 */
export type RunningViewTransition = {
  finished: Promise<void>;
  resolveFinished: () => void;
  stopped: boolean;
};

/**
 * Full host config implemented by this renderer.
 *
 * The implementation is split into functional slices (see the sibling modules), each checked with
 * `satisfies Partial<TestHostConfig>` and composed in `./index.ts`.
 */
export type TestHostConfig = ReactReconciler.HostConfig<
  Type,
  Props,
  HostContainer,
  Instance,
  TextInstance,
  ActivityInstance,
  SuspenseInstance,
  HydratableInstance,
  FormInstance,
  PublicInstance,
  HostContext,
  ChildSet,
  TimeoutHandle,
  NoTimeout,
  TransitionStatus,
  SuspendedState,
  RendererInspectionConfig,
  FormStateMarkerInstance,
  HoistableRoot,
  Resource,
  InstanceMeasurement,
  RunningViewTransition,
  FragmentInstance
>;
