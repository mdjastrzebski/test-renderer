import type ReactReconciler from "react-reconciler";
import type { Fiber } from "react-reconciler";

import type { Tag } from "../constants";
import type { RootOptions } from "../renderer";
import type { TestInstance } from "../test-instance";
import type { JsonElement } from "../to-json";

export type Type = string;
export type Props = Record<string, unknown>;
export type TransformHiddenInstanceProps = (input: { props: Props; type: Type }) => Props;

export type CreateRefValue = (instance: TestInstance) => object | null | undefined;

/**
 * Describes a host element passed to `validateElement`.
 * `parentType` is the type of the direct host parent, or `null` directly under the root.
 */
export type ElementInfo = {
  type: string;
  props: Readonly<Record<string, unknown>>;
  parentType: string | null;
};

/** Callback of the `validateElement` root option. Throw to reject a host element. */
export type ValidateElement = (element: ElementInfo) => void;

/**
 * Describes a text node passed to `validateText`.
 * `parentType` is the type of the direct host parent, or `null` directly under the root.
 */
export type TextInfo = {
  text: string;
  parentType: string | null;
};

/** Callback of the `validateText` root option. Throw to reject a text node. */
export type ValidateText = (text: TextInfo) => void;

export type RootConfig = Pick<
  RootOptions,
  | "textComponentTypes"
  | "publicTextComponentTypes"
  | "transformHiddenInstanceProps"
  | "createRefValue"
  | "validateElement"
  | "validateText"
>;

export type InternalRoot = {
  container: Container;
  config: RootConfig;
  isUnmounted: boolean;
  attachedContainers: Set<Container>;
};

export type Container = {
  tag: typeof Tag.Container;
  type: string;
  props: Props;
  parent: Container | Instance | null;
  children: InternalNode[];
  root: InternalRoot | null;
  isHidden: false;
};

export type InternalNode = Instance | TextInstance | Container;

export type Instance = {
  tag: typeof Tag.Instance;
  type: string;
  props: Props;
  propsBeforeHiding: Props | null;
  children: InternalNode[];
  parent: Container | Instance | null;
  root: InternalRoot;
  isHidden: boolean;
  unstable_fiber: Fiber;
};

export type FormInstance = Instance;

export type TextInstance = {
  tag: typeof Tag.Text;
  text: string;
  parent: Container | Instance | null;
  root: InternalRoot;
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
  isRoot?: boolean;
  root: InternalRoot;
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
  Container,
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
