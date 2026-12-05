import { CONTAINER_TYPE, Tag } from "../constants";
import type { Container, HostContainer, Instance, ReconcilerConfig, TextInstance } from "./types";

export const nodeToInstanceMap = new WeakMap<object, Instance>();

const portalChildren = new WeakSet<Instance | TextInstance>();

export const unmountedRoots = new WeakSet<Container>();

export function createRootContainer(config: ReconcilerConfig): Container {
  return {
    tag: Tag.Container,
    type: CONTAINER_TYPE,
    props: {},
    parent: null,
    children: [],
    isHidden: false,
    config,
  };
}

export function getContainerTarget(container: HostContainer): Container | Instance {
  return container.tag === Tag.PortalContainer ? container.target : container;
}

export function getRootContainer(container: HostContainer): Container {
  const target = getContainerTarget(container);
  return target.tag === Tag.Container ? target : target.rootContainer;
}

export function appendChildToParent(
  parentInstance: Container | Instance,
  child: Instance | TextInstance,
): void {
  const children = parentInstance.children;
  const index = children.indexOf(child);
  if (index !== -1) {
    children.splice(index, 1);
  }

  child.parent = parentInstance;

  let insertIndex = children.length;
  while (insertIndex > 0 && !isOwnChild(children[insertIndex - 1])) {
    insertIndex--;
  }

  if (insertIndex === children.length) {
    children.push(child);
  } else {
    children.splice(insertIndex, 0, child);
  }
}

export function appendPortalChildToParent(
  parentInstance: Container | Instance,
  child: Instance | TextInstance,
): void {
  const index = parentInstance.children.indexOf(child);
  if (index !== -1) {
    parentInstance.children.splice(index, 1);
  }

  child.parent = parentInstance;
  portalChildren.add(child);
  parentInstance.children.push(child);
}

export function insertBeforeChild(
  parentInstance: Container | Instance,
  child: Instance | TextInstance,
  beforeChild: Instance | TextInstance,
): void {
  const index = parentInstance.children.indexOf(child);
  if (index !== -1) {
    parentInstance.children.splice(index, 1);
  }

  child.parent = parentInstance;
  const beforeIndex = parentInstance.children.indexOf(beforeChild);
  parentInstance.children.splice(beforeIndex, 0, child);
}

export function insertPortalChildBefore(
  parentInstance: Container | Instance,
  child: Instance | TextInstance,
  beforeChild: Instance | TextInstance,
): void {
  portalChildren.add(child);
  insertBeforeChild(parentInstance, child, beforeChild);
}

export function removeChildFromParent(
  parentInstance: Container | Instance,
  child: Instance | TextInstance,
): void {
  const index = parentInstance.children.indexOf(child);
  if (index !== -1) {
    parentInstance.children.splice(index, 1);
  }

  child.parent = null;
}

export function clearOwnChildren(container: Container): void {
  const kept: Array<Instance | TextInstance> = [];
  for (const child of container.children) {
    if (isOwnChild(child)) {
      child.parent = null;
    } else {
      kept.push(child);
    }
  }

  container.children.splice(0, container.children.length, ...kept);
}

function isOwnChild(node: Instance | TextInstance): boolean {
  return !portalChildren.has(node);
}

export function formatInstanceType(instance: Instance | TextInstance): string {
  return instance.tag === Tag.Text ? `text: "${instance.text}"` : instance.type;
}

export function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) {
    return true;
  }

  if (typeof left === "function" && typeof right === "function") {
    return true;
  }

  const leftIsArray = Array.isArray(left);
  const rightIsArray = Array.isArray(right);
  if (leftIsArray || rightIsArray) {
    if (!leftIsArray || !rightIsArray || left.length !== right.length) {
      return false;
    }

    for (let i = 0; i < left.length; i++) {
      if (!deepEqual(left[i], right[i])) {
        return false;
      }
    }

    return true;
  }

  if (typeof left !== "object" || typeof right !== "object" || left === null || right === null) {
    return false;
  }

  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  for (const key of leftKeys) {
    if (
      !(key in right) ||
      !deepEqual((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key])
    ) {
      return false;
    }
  }

  return true;
}
