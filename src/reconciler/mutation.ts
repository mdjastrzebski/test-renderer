import type { Fiber } from "react-reconciler";

import { Tag } from "../constants";
import { mark } from "../performance";
import type {
  Container,
  HostContainer,
  Instance,
  Props,
  TestHostConfig,
  TextInstance,
  Type,
} from "./types";
import {
  appendChildToParent,
  appendPortalChildToParent,
  clearOwnChildren,
  formatInstanceType,
  getContainerTarget,
  insertBeforeChild,
  insertPortalChildBefore,
  removeChildFromParent,
} from "./utils";

export const mutationHostConfig = {
  supportsMutation: true,

  supportsPersistence: false,

  appendChild(parentInstance: Instance, child: Instance | TextInstance): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/appendChild", {
        parentType: parentInstance.type,
        childType: formatInstanceType(child),
      });
    }

    appendChildToParent(parentInstance, child);
  },

  appendChildToContainer(container: HostContainer, child: Instance | TextInstance): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/appendChildToContainer", {
        childType: formatInstanceType(child),
      });
    }

    if (container.tag === Tag.PortalContainer) {
      appendPortalChildToParent(container.target, child);
    } else {
      appendChildToParent(container, child);
    }
  },

  insertBefore(
    parentInstance: Instance,
    child: Instance | TextInstance,
    beforeChild: Instance | TextInstance,
  ): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/insertBefore", {
        parentType: parentInstance.type,
        childType: formatInstanceType(child),
        beforeChildType: formatInstanceType(beforeChild),
      });
    }
    insertBeforeChild(parentInstance, child, beforeChild);
  },

  insertInContainerBefore(
    container: HostContainer,
    child: Instance | TextInstance,
    beforeChild: Instance | TextInstance,
  ): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/insertInContainerBefore", {
        childType: formatInstanceType(child),
        beforeChildType: formatInstanceType(beforeChild),
      });
    }

    if (container.tag === Tag.PortalContainer) {
      insertPortalChildBefore(container.target, child, beforeChild);
    } else {
      insertBeforeChild(container, child, beforeChild);
    }
  },

  removeChild(parentInstance: Instance, child: Instance | TextInstance): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/removeChild", {
        parentType: parentInstance.type,
        childType: formatInstanceType(child),
      });
    }
    removeChildFromParent(parentInstance, child);
  },

  removeChildFromContainer(container: HostContainer, child: Instance | TextInstance): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/removeChildFromContainer", {
        childType: formatInstanceType(child),
      });
    }
    removeChildFromParent(getContainerTarget(container), child);
  },

  resetTextContent(instance: Instance): void {
    mark("reconciler/resetTextContent", { type: instance.type });
  },

  commitTextUpdate(textInstance: TextInstance, oldText: string, newText: string): void {
    mark("reconciler/commitTextUpdate", { oldText, newText });

    textInstance.text = newText;
  },

  commitMount(_instance: Instance, type: Type, _props: Props, _internalHandle: Fiber): void {
    mark("reconciler/commitMount", { type });
  },

  commitUpdate(
    instance: Instance,
    type: Type,
    _prevProps: Props,
    nextProps: Props,
    internalHandle: Fiber,
  ): void {
    mark("reconciler/commitUpdate", { type });

    instance.type = type;
    if (instance.isHidden && instance.rootContainer.config.transformHiddenInstanceProps != null) {
      instance.propsBeforeHiding = nextProps;
      instance.props = instance.rootContainer.config.transformHiddenInstanceProps({
        props: nextProps,
        type: instance.type,
      });
    } else {
      instance.props = nextProps;
      instance.propsBeforeHiding = null;
    }
    instance.unstable_fiber = internalHandle;
  },

  hideInstance(instance: Instance): void {
    mark("reconciler/hideInstance", { type: instance.type });

    if (instance.isHidden) {
      return;
    }

    instance.isHidden = true;
    instance.propsBeforeHiding = instance.props;

    const transformHiddenInstanceProps = instance.rootContainer.config.transformHiddenInstanceProps;
    if (transformHiddenInstanceProps) {
      const { props, type } = instance;
      instance.props = transformHiddenInstanceProps({ props, type });
    }
  },

  hideTextInstance(textInstance: TextInstance): void {
    mark("reconciler/hideTextInstance", { text: textInstance.text });

    textInstance.isHidden = true;
  },

  unhideInstance(instance: Instance, _props: Props): void {
    mark("reconciler/unhideInstance", { type: instance.type });

    instance.isHidden = false;

    const transformHiddenInstanceProps = instance.rootContainer.config.transformHiddenInstanceProps;
    if (transformHiddenInstanceProps && instance.propsBeforeHiding) {
      instance.props = instance.propsBeforeHiding;
      instance.propsBeforeHiding = null;
    }
  },

  unhideTextInstance(textInstance: TextInstance, _text: string): void {
    mark("reconciler/unhideTextInstance", { text: textInstance.text });

    textInstance.isHidden = false;
  },

  clearContainer(container: Container): void {
    mark("reconciler/clearContainer");

    clearOwnChildren(container);
  },
} satisfies Partial<TestHostConfig>;
