import { CONTAINER_TYPE, Tag } from "../constants";
import type { Container, HostContainer, Instance, ReconcilerConfig, TextInstance } from "./types";

/**
 * Maps public nodes handed to user code (`TestInstance`, scope instances) back to the host
 * instances they were created from.
 */
export const nodeToInstanceMap = new WeakMap<object, Instance>();

/**
 * Host nodes that a portal placed into their parent. A parent's children list its own React
 * children first, then portal children, so each side can change without moving the other.
 */
const portalChildren = new WeakSet<Instance | TextInstance>();

/**
 * Root containers that have been unmounted. Portals into their nodes are rejected.
 */
export const unmountedRoots = new WeakSet<Container>();

/**
 * Creates the root container: the container React renders into.
 */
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

/**
 * Resolves a `containerInfo` React passed in to the node whose children it changes.
 */
export function getContainerTarget(container: HostContainer): Container | Instance {
  return container.tag === Tag.PortalContainer ? container.target : container;
}

/**
 * Resolves a `containerInfo` React passed in to the root container whose config applies.
 */
export function getRootContainer(container: HostContainer): Container {
  const target = getContainerTarget(container);
  return target.tag === Tag.Container ? target : target.rootContainer;
}

/**
 * Adds the child after the parent's own children (before any portal children), moving it if it is
 * already there.
 */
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

/**
 * Adds a portal child at the end of the target's children, moving it if it is already there.
 */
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

/**
 * Places the child before `beforeChild` in the parent's list of children.
 *
 * React uses this both for insertions and for reordering nodes, so the child is removed from its
 * current position first.
 */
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

/**
 * Places a portal child before `beforeChild`, another portal child of the same parent.
 */
export function insertPortalChildBefore(
  parentInstance: Container | Instance,
  child: Instance | TextInstance,
  beforeChild: Instance | TextInstance,
): void {
  portalChildren.add(child);
  insertBeforeChild(parentInstance, child, beforeChild);
}

/**
 * Removes the child from the parent's list of children.
 *
 * React only calls this for the top-level node being removed; the rest of the subtree is left to
 * garbage collection.
 */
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

/**
 * Removes the container's own children, keeping the children portals placed into it: their
 * portals remove them.
 */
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

/** Whether the node is one of its parent's own React children, not a portal child. */
function isOwnChild(node: Instance | TextInstance): boolean {
  return !portalChildren.has(node);
}

export function formatInstanceType(instance: Instance | TextInstance): string {
  return instance.tag === Tag.Text ? `text: "${instance.text}"` : instance.type;
}

/**
 * Structural equality.
 *
 * Two functions are always treated as equal: props routinely carry a fresh inline callback every
 * render, and callback identity is not part of an instance's rendered content.
 *
 * Written with plain loops rather than `Array.prototype.every`/arrow callbacks: this recurses
 * once per value in the compared trees, and avoiding a closure allocation per call matters at
 * that scale.
 */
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
