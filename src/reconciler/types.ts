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
 * A view that holds React content but that React does not create or move.
 *
 * The root container is the one React renders into: its `type` is `""` and its `props` are empty,
 * so it renders as `<>{...}</>`. It has no parent and is its own `rootContainer`.
 *
 * Native containers come from `createContainer`. Test code attaches them under host nodes, and
 * React content reaches them only through portals. A native container starts without a root
 * (`rootContainer` is `null`) and joins one the first time it is attached or a portal renders
 * into it. It keeps that root, and its `config` is that root's config.
 */
export type Container = {
  tag: typeof Tag.Container;
  type: string;
  props: Props;
  parent: Container | Instance | null;
  children: HostNode[];
  rootContainer: Container | null;
  isHidden: false;
  config: ReconcilerConfig;
};

/** A node in a parent's `children`: an element, a text node, or an attached native container. */
export type HostNode = Instance | TextInstance | Container;

/**
 * What `createPortal` hands React as the portal's `containerInfo`. React passes it to the
 * container methods (`appendChildToContainer` and friends), which change `target.children`, and as
 * `rootContainer` to every host node created inside the portal.
 *
 * There is one per target, so re-rendering a portal keeps the same `containerInfo` and React does
 * not remount its content.
 */
export type PortalContainer = {
  tag: typeof Tag.PortalContainer;
  target: Container | Instance;
};

/** Any `containerInfo` React passes to the host config: a root container or a portal target. */
export type HostContainer = Container | PortalContainer;

export type Instance = {
  tag: typeof Tag.Instance;
  type: string;
  props: Props;
  propsBeforeHiding: Props | null;
  children: HostNode[];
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

export type FragmentInstance = {
  children: Array<Instance | TextInstance>;
  unstable_fiber: Fiber;
};

export type InstanceMeasurement = JsonElement | null;

export type RunningViewTransition = {
  finished: Promise<void>;
  resolveFinished: () => void;
  stopped: boolean;
};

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
