import { CONTAINER_TYPE, Tag } from "../constants";
import type {
  Container,
  HostContainer,
  HostNode,
  Instance,
  ReconcilerConfig,
  TextInstance,
} from "./types";

export const nodeToInstanceMap = new WeakMap<object, Instance>();

const portalChildren = new WeakSet<Instance | TextInstance>();

export const unmountedRoots = new WeakSet<Container>();

export const deletedInstances = new WeakSet<Instance>();

const attachedContainers = new WeakMap<Container, Set<Container>>();

export function createRootContainer(config: ReconcilerConfig): Container {
  const container: Container = {
    tag: Tag.Container,
    type: CONTAINER_TYPE,
    props: {},
    parent: null,
    children: [],
    rootContainer: null,
    isHidden: false,
    config,
  };
  container.rootContainer = container;
  return container;
}

export function createNativeContainer(type: string, props: Record<string, unknown>): Container {
  return {
    tag: Tag.Container,
    type,
    props,
    parent: null,
    children: [],
    rootContainer: null,
    isHidden: false,
    config: {},
  };
}

export function isRootContainer(node: HostNode | undefined): node is Container {
  return node?.tag === Tag.Container && node.rootContainer === node;
}

export function isNativeContainer(node: HostNode | undefined): node is Container {
  return node?.tag === Tag.Container && node.rootContainer !== node;
}

export function bindContainerToRoot(container: Container, rootContainer: Container): void {
  if (container.rootContainer === null) {
    container.rootContainer = rootContainer;
    container.config = rootContainer.config;
  }
}

export function markRootUnmounted(rootContainer: Container): void {
  unmountedRoots.add(rootContainer);
  for (const container of [...(attachedContainers.get(rootContainer) ?? [])]) {
    detachContainerFromParent(container);
  }
}

export function getContainerTarget(container: HostContainer): Container | Instance {
  return container.tag === Tag.PortalContainer ? container.target : container;
}

export function getRootContainer(node: HostContainer | Instance): Container {
  const rootContainer = (node.tag === Tag.PortalContainer ? node.target : node).rootContainer;
  if (rootContainer === null) {
    throw new Error("Internal error: the node has no root yet.");
  }

  return rootContainer;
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

  markDeleted(child);
  child.parent = null;
}

export function clearOwnChildren(container: Container): void {
  const kept: HostNode[] = [];
  for (const child of container.children) {
    if (isOwnChild(child)) {
      child.parent = null;
    } else {
      kept.push(child);
    }
  }

  container.children.splice(0, container.children.length, ...kept);
}

export function getAttachedContainers(parent: Container | Instance): Container[] {
  return parent.children.filter((child) => child.tag === Tag.Container);
}

export function attachContainerToParent(
  container: Container,
  parent: Container | Instance,
  index?: number,
): void {
  detachContainerFromParent(container);

  const children = parent.children;
  let start = 0;
  while (start < children.length && isOwnChild(children[start])) {
    start++;
  }

  let end = start;
  while (end < children.length && children[end].tag === Tag.Container) {
    end++;
  }

  children.splice(index === undefined ? end : start + index, 0, container);
  container.parent = parent;

  const rootContainer = getRootContainer(container);
  let attached = attachedContainers.get(rootContainer);
  if (attached === undefined) {
    attached = new Set();
    attachedContainers.set(rootContainer, attached);
  }
  attached.add(container);
}

export function detachContainerFromParent(container: Container): void {
  const parent = container.parent;
  if (parent === null) {
    return;
  }

  const index = parent.children.indexOf(container);
  if (index !== -1) {
    parent.children.splice(index, 1);
  }

  container.parent = null;
  if (container.rootContainer !== null) {
    attachedContainers.get(container.rootContainer)?.delete(container);
  }
}

function markDeleted(node: Instance | TextInstance): void {
  if (node.tag === Tag.Text) {
    return;
  }

  deletedInstances.add(node);
  for (const child of node.children) {
    if (child.tag !== Tag.Container && isOwnChild(child)) {
      markDeleted(child);
    }
  }
}

function isOwnChild(node: HostNode): boolean {
  return node.tag !== Tag.Container && !portalChildren.has(node);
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
