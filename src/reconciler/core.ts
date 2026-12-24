import type { Fiber } from "react-reconciler";

import { Tag } from "../constants";
import { mark, measureEnd, measureStart } from "../performance";
import { TestInstance } from "../test-instance";
import { formatTextOutsideTextComponentMessage } from "../utils";
import type {
  Container,
  HostContext,
  Instance,
  InternalRoot,
  Props,
  PublicInstance,
  TestHostConfig,
  TextInstance,
  Type,
  ValidationParent,
} from "./types";
import {
  appendChildToParent,
  bindContainerToRoot,
  formatInstanceType,
  getRoot,
  isRootContainer,
  nodeToInstanceMap,
} from "./utils";

let workInProgressRoot: InternalRoot | null = null;

const injectIntoDevToolsOnlyFields = {
  rendererPackageName: "test-renderer",
  rendererVersion: "",
  extraDevToolsConfig: null,
};

export const coreHostConfig = {
  isPrimaryRenderer: true,

  warnsIfNotActing: true,

  ...injectIntoDevToolsOnlyFields,

  supportsHydration: false,

  // oxlint-disable-next-line max-params -- React calls this method with positional arguments
  createInstance(
    type: Type,
    props: Props,
    _hostContainer: Container,
    hostContext: HostContext,
    internalHandle: Fiber,
  ): Instance {
    mark("reconciler/createInstance", { type });

    hostContext.root.config.validateElement?.({
      type,
      props,
      parent: hostContext.parent,
    });

    return {
      tag: Tag.Instance,
      type,
      props,
      propsBeforeHiding: null,
      isHidden: false,
      children: [],
      parent: null,
      root: hostContext.root,
      unstable_fiber: internalHandle,
    };
  },

  createTextInstance(
    text: string,
    _hostContainer: Container,
    hostContext: HostContext,
    _internalHandle: Fiber,
  ): TextInstance {
    mark("reconciler/createTextInstance", { text });

    const root = hostContext.root;
    if (root.config.textComponentTypes && !hostContext.isInsideText) {
      const componentTypes = root.config.publicTextComponentTypes ?? root.config.textComponentTypes;

      throw new Error(
        formatTextOutsideTextComponentMessage(text, componentTypes, hostContext.type),
      );
    }

    root.config.validateText?.({ text, parent: hostContext.parent });

    return {
      tag: Tag.Text,
      text,
      parent: null,
      root,
      isHidden: false,
    };
  },

  appendInitialChild(parentInstance: Instance, child: Instance | TextInstance): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/appendInitialChild", {
        parentType: parentInstance.type,
        childType: formatInstanceType(child),
      });
    }

    appendChildToParent(parentInstance, child);
  },

  finalizeInitialChildren(
    instance: Instance,
    _type: Type,
    _props: Props,
    _hostContext: HostContext,
  ): boolean {
    mark("reconciler/finalizeInitialChildren", { type: instance.type });

    return false;
  },

  shouldSetTextContent(type: Type, _props: Props): boolean {
    mark("reconciler/shouldSetTextContent", { type, result: false });

    return false;
  },

  getRootHostContext(hostContainer: Container): HostContext {
    mark("reconciler/getRootHostContext");

    let root: InternalRoot;
    let type = hostContainer.type;
    let parent: ValidationParent = null;
    if (isRootContainer(hostContainer)) {
      root = getRoot(hostContainer);
      workInProgressRoot = root;
      type = "ROOT";
    } else {
      if (workInProgressRoot !== null) {
        bindContainerToRoot(hostContainer, workInProgressRoot);
      }

      root = getRoot(hostContainer);
      if (workInProgressRoot !== null && root !== workInProgressRoot) {
        throw new Error(
          "createPortal(...): the target belongs to a different root. Render the portal into a portal container of the same root.",
        );
      }

      parent = { kind: "container", type };
    }

    return {
      type,
      isInsideText: false,
      parent,
      root,
    };
  },

  getChildHostContext(parentHostContext: HostContext, type: Type): HostContext {
    mark("reconciler/getChildHostContext", { type });

    const isInsideText = Boolean(parentHostContext.root.config.textComponentTypes?.includes(type));
    return {
      ...parentHostContext,
      type,
      isInsideText,
      parent: { kind: "element", type },
    };
  },

  getPublicInstance(instance: Instance | TextInstance): PublicInstance {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/getPublicInstance", {
        type: formatInstanceType(instance),
      });
    }

    if (instance.tag === Tag.Text) {
      return null;
    }

    const testInstance = TestInstance.fromInstance(instance);
    nodeToInstanceMap.set(testInstance, instance);

    return TestInstance.getRefValue(instance);
  },

  prepareForCommit(_containerInfo: Container) {
    mark("reconciler/prepareForCommit");
    measureStart("react/commit");

    return null;
  },

  resetAfterCommit(_containerInfo: Container): void {
    measureEnd("react/commit");
    mark("reconciler/resetAfterCommit");
  },

  preparePortalMount(_containerInfo: Container): void {
    mark("reconciler/preparePortalMount");
  },

  getInstanceFromNode(node: object): Fiber | null | undefined {
    mark("reconciler/getInstanceFromNode");

    const instance = nodeToInstanceMap.get(node);
    if (instance !== undefined) {
      return instance.unstable_fiber;
    }

    return null;
  },

  beforeActiveInstanceBlur(): void {
    mark("reconciler/beforeActiveInstanceBlur");
  },

  afterActiveInstanceBlur(): void {
    mark("reconciler/afterActiveInstanceBlur");
  },

  prepareScopeUpdate(scopeInstance: object, instance: Instance): void {
    mark("reconciler/prepareScopeUpdate");

    nodeToInstanceMap.set(scopeInstance, instance);
  },

  getInstanceFromScope(scopeInstance: object): Instance | null {
    mark("reconciler/getInstanceFromScope");

    return nodeToInstanceMap.get(scopeInstance) ?? null;
  },

  detachDeletedInstance(_node: Instance): void {
    mark("reconciler/detachDeletedInstance");
  },
} satisfies Partial<TestHostConfig>;
