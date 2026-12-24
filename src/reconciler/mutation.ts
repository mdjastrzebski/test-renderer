import type { Fiber } from "react-reconciler";

import { mark } from "../performance";
import type { Container, Instance, Props, TestHostConfig, TextInstance, Type } from "./types";
import {
  appendChildToParent,
  clearOwnChildren,
  formatInstanceType,
  getValidationParent,
  insertBeforeChild,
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

  appendChildToContainer(container: Container, child: Instance | TextInstance): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/appendChildToContainer", {
        childType: formatInstanceType(child),
      });
    }

    appendChildToParent(container, child);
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
    container: Container,
    child: Instance | TextInstance,
    beforeChild: Instance | TextInstance,
  ): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/insertInContainerBefore", {
        childType: formatInstanceType(child),
        beforeChildType: formatInstanceType(beforeChild),
      });
    }

    insertBeforeChild(container, child, beforeChild);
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

  removeChildFromContainer(container: Container, child: Instance | TextInstance): void {
    if (globalThis.TEST_RENDERER_ENABLE_PROFILING) {
      mark("reconciler/removeChildFromContainer", {
        childType: formatInstanceType(child),
      });
    }
    removeChildFromParent(container, child);
  },

  resetTextContent(instance: Instance): void {
    mark("reconciler/resetTextContent", { type: instance.type });
  },

  commitTextUpdate(textInstance: TextInstance, oldText: string, newText: string): void {
    mark("reconciler/commitTextUpdate", { oldText, newText });

    textInstance.root.config.validateText?.({
      text: newText,
      parent: getValidationParent(textInstance),
    });
    textInstance.text = newText;
  },

  commitMount(_instance: Instance, type: Type, _props: Props, _internalHandle: Fiber): void {
    mark("reconciler/commitMount", { type });
  },

  // oxlint-disable-next-line max-params -- React calls this method with positional arguments
  commitUpdate(
    instance: Instance,
    type: Type,
    _prevProps: Props,
    nextProps: Props,
    internalHandle: Fiber,
  ): void {
    mark("reconciler/commitUpdate", { type });

    instance.root.config.validateElement?.({
      type,
      props: nextProps,
      parent: getValidationParent(instance),
    });
    instance.type = type;
    if (instance.isHidden && instance.root.config.transformHiddenInstanceProps != null) {
      instance.propsBeforeHiding = nextProps;
      instance.props = instance.root.config.transformHiddenInstanceProps({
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

    const transformHiddenInstanceProps = instance.root.config.transformHiddenInstanceProps;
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

    const transformHiddenInstanceProps = instance.root.config.transformHiddenInstanceProps;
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
