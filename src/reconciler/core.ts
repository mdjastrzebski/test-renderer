import type { Fiber } from "react-reconciler";

import { Tag } from "../constants";
import { mark, measureEnd, measureStart } from "../performance";
import { TestInstance } from "../test-instance";
import { formatComponentList } from "../utils";
import type {
  Container,
  HostContainer,
  HostContext,
  Instance,
  Props,
  PublicInstance,
  TestHostConfig,
  TextInstance,
  Type,
} from "./types";
import {
  appendChildToParent,
  bindContainerToRoot,
  deletedInstances,
  formatInstanceType,
  getRootContainer,
  nodeToInstanceMap,
} from "./utils";

let renderingRootContainer: Container | null = null;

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

  createInstance(
    type: Type,
    props: Props,
    rootContainer: HostContainer,
    _hostContext: HostContext,
    internalHandle: Fiber,
  ): Instance {
    mark("reconciler/createInstance", { type });

    return {
      tag: Tag.Instance,
      type,
      props,
      propsBeforeHiding: null,
      isHidden: false,
      children: [],
      parent: null,
      rootContainer: getRootContainer(rootContainer),
      unstable_fiber: internalHandle,
    };
  },

  createTextInstance(
    text: string,
    hostContainer: HostContainer,
    hostContext: HostContext,
    _internalHandle: Fiber,
  ): TextInstance {
    mark("reconciler/createTextInstance", { text });

    const rootContainer = getRootContainer(hostContainer);
    if (rootContainer.config.textComponentTypes && !hostContext.isInsideText) {
      const componentTypes =
        rootContainer.config.publicTextComponentTypes ?? rootContainer.config.textComponentTypes;

      throw new Error(
        `Invariant Violation: Text strings must be rendered within a ${formatComponentList(
          componentTypes,
        )} component. Detected attempt to render "${text}" string within a <${
          hostContext.type
        }> component.`,
      );
    }

    return {
      tag: Tag.Text,
      text,
      parent: null,
      rootContainer,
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

  getRootHostContext(container: HostContainer): HostContext {
    mark("reconciler/getRootHostContext");

    if (container.tag === Tag.Container) {
      renderingRootContainer = container;
    } else if (renderingRootContainer !== null) {
      const target = container.target;
      if (target.tag === Tag.Container) {
        bindContainerToRoot(target, renderingRootContainer);
      }

      if (getRootContainer(container) !== renderingRootContainer) {
        throw new Error(
          "createPortal(...): the target belongs to a different root. Portal into an element or container of the root rendering the portal.",
        );
      }
    }

    return {
      type: "ROOT",
      config: getRootContainer(container).config,
      isInsideText: false,
    };
  },

  getChildHostContext(parentHostContext: HostContext, type: Type): HostContext {
    mark("reconciler/getChildHostContext", { type });

    const isInsideText = Boolean(parentHostContext.config.textComponentTypes?.includes(type));
    return { ...parentHostContext, type: type, isInsideText };
  },

  getPublicInstance(instance: Instance | TextInstance): PublicInstance {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/getPublicInstance", {
        type: formatInstanceType(instance),
      });
    }

    switch (instance.tag) {
      case Tag.Instance: {
        const testInstance = TestInstance.fromInstance(instance);
        nodeToInstanceMap.set(testInstance, instance);

        return TestInstance.getRefValue(instance);
      }

      default:
        return null;
    }
  },

  prepareForCommit(_containerInfo: HostContainer) {
    mark("reconciler/prepareForCommit");
    measureStart("react/commit");

    return null;
  },

  resetAfterCommit(_containerInfo: HostContainer): void {
    measureEnd("react/commit");
    mark("reconciler/resetAfterCommit");
  },

  preparePortalMount(_containerInfo: HostContainer): void {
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

  detachDeletedInstance(node: Instance): void {
    mark("reconciler/detachDeletedInstance");

    deletedInstances.add(node);
  },
} satisfies Partial<TestHostConfig>;
