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
 * The direct host parent of a validated node: a host element, or the portal container for content
 * directly inside a portal. `null` directly under the root.
 */
export type ValidationParent =
  | { readonly kind: "element"; readonly type: string }
  | { readonly kind: "container"; readonly type: string }
  | null;

/** Describes a host element passed to `validateElement`. */
export type ElementValidationInfo = {
  readonly type: string;
  readonly props: Readonly<Record<string, unknown>>;
  readonly parent: ValidationParent;
};

/** Describes a text node passed to `validateText`. */
export type TextValidationInfo = {
  readonly text: string;
  readonly parent: ValidationParent;
};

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
export type SuspendedState = undefined;
export type HydratableInstance = object;
export type PublicInstance = object | null;
export type ChildSet = never;
export type TimeoutHandle = ReturnType<typeof setTimeout>;
export type NoTimeout = -1;
export type TransitionStatus = null;
export type RendererInspectionConfig = null;
export type FormStateMarkerInstance = object;
export type HoistableRoot = object;
export type Resource = object;

export type HostContext = {
  type: string;
  isInsideText: boolean;
  parent: ValidationParent;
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
