import { CONTAINER_TYPE, Tag } from "../constants";
import type {
  Container,
  Instance,
  InternalNode,
  InternalRoot,
  RootConfig,
  TextInstance,
  ValidationParent,
} from "./types";

export const nodeToInstanceMap = new WeakMap<object, Instance>();

export function createInternalRoot(config: RootConfig): InternalRoot {
  const container: Container = {
    tag: Tag.Container,
    type: CONTAINER_TYPE,
    props: {},
    parent: null,
    children: [],
    root: null,
    isHidden: false,
  };
  const root: InternalRoot = {
    container,
    config,
    isUnmounted: false,
    attachedContainers: new Set(),
  };
  container.root = root;
  return root;
}

export function createPortalContainer(type: string, props: Record<string, unknown>): Container {
  return {
    tag: Tag.Container,
    type,
    props,
    parent: null,
    children: [],
    root: null,
    isHidden: false,
  };
}

export function isRootContainer(node: InternalNode | undefined): node is Container {
  return node?.tag === Tag.Container && node.root?.container === node;
}

export function isPortalContainer(node: InternalNode | undefined): node is Container {
  return node?.tag === Tag.Container && node.root?.container !== node;
}

export function getValidationParent(node: Instance | TextInstance): ValidationParent {
  const parent = node.parent;
  if (parent?.tag === Tag.Instance) {
    return { kind: "element", type: parent.type };
  }

  if (parent !== null && isPortalContainer(parent)) {
    return { kind: "container", type: parent.type };
  }

  return null;
}

export function bindContainerToRoot(container: Container, root: InternalRoot): void {
  if (container.root === null) {
    container.root = root;
  }
}

export function markRootUnmounted(root: InternalRoot): void {
  root.isUnmounted = true;
  for (const container of root.attachedContainers) {
    detachContainerFromParent(container);
  }
}

export function getRoot(node: Container | Instance): InternalRoot {
  const root = node.root;
  if (root === null) {
    throw new Error("Internal error: the node has no root yet.");
  }

  return root;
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
  while (insertIndex > 0 && children[insertIndex - 1].tag === Tag.Container) {
    insertIndex--;
  }

  if (insertIndex === children.length) {
    children.push(child);
  } else {
    children.splice(insertIndex, 0, child);
  }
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
  const kept: InternalNode[] = [];
  for (const child of container.children) {
    if (child.tag === Tag.Container) {
      kept.push(child);
    } else {
      child.parent = null;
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
  let start = children.length;
  while (start > 0 && children[start - 1].tag === Tag.Container) {
    start--;
  }

  children.splice(index === undefined ? children.length : start + index, 0, container);
  container.parent = parent;

  getRoot(container).attachedContainers.add(container);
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
  container.root?.attachedContainers.delete(container);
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

  if (Array.isArray(left) && Array.isArray(right)) {
    return areArraysEqual(left, right);
  }

  if (Array.isArray(left) || Array.isArray(right)) {
    return false;
  }

  if (typeof left !== "object" || typeof right !== "object" || left === null || right === null) {
    return false;
  }

  return arePropertiesEqual(left, right);
}

function areArraysEqual(left: unknown[], right: unknown[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  for (let i = 0; i < left.length; i++) {
    if (!deepEqual(left[i], right[i])) {
      return false;
    }
  }

  return true;
}

function arePropertiesEqual(left: object, right: object): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  for (const key of leftKeys) {
    if (
      !(key in right) ||
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- both values are objects, and the key comes from Object.keys
      !deepEqual((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key])
    ) {
      return false;
    }
  }

  return true;
}
