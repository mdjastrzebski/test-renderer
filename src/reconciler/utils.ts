import { CONTAINER_TYPE, Tag } from "../constants";
import type {
  Container,
  HostContainer,
  HostNode,
  Instance,
  ReconcilerConfig,
  TextInstance,
} from "./types";

/**
 * Maps public nodes handed to user code (`TestInstance`, scope instances) back to the host
 * instances they were created from.
 */
export const nodeToInstanceMap = new WeakMap<object, Instance>();

/**
 * Host nodes that a portal placed into their parent. A parent's children always list its own
 * React children first, then its attached containers, then portal children, so each side can
 * change without disturbing the others.
 */
const portalChildren = new WeakSet<HostNode>();

/**
 * Roots that have been unmounted. Portals into their elements are rejected.
 */
export const unmountedContainers = new WeakSet<Container>();

/**
 * Host instances React has deleted. Native containers can't be attached to them.
 */
export const deletedInstances = new WeakSet<Instance>();

/**
 * Creates the root container: the container React renders into. It is its own `rootContainer`.
 */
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

/** Whether the container is the root container React renders into. */
export function isRootContainer(container: Container): boolean {
  return container.rootContainer === container;
}

/** React's own children of a parent: not attached containers and not portal children. */
function isOwnChild(node: HostNode): boolean {
  return node.tag !== Tag.Container && !portalChildren.has(node);
}

/**
 * Resolves a `containerInfo` React passed in to the node whose children it changes.
 */
export function getContainerTarget(container: HostContainer): Container | Instance {
  return container.tag === Tag.PortalContainer ? container.target : container;
}

/**
 * Resolves a `containerInfo` React passed in (or a host node) to the root whose config applies. A
 * portal's root is known by the time React creates its children: `getRootHostContext` sets it when
 * React enters the portal. Elements and root containers always have a root.
 */
export function getRootContainer(node: HostContainer | Instance): Container {
  const rootContainer = node.rootContainer;
  if (rootContainer === null) {
    throw new Error("Internal error: the node has no root yet.");
  }

  return rootContainer;
}

/**
 * Adds the child after the parent's own children (before any attached containers and portal
 * children), moving it if it is already there.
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
  portalChildren.delete(child);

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
 * current position first. `beforeChild` is always on the same side (own or portal) as `child`, so
 * attached containers between the two sides stay where they are.
 */
export function insertBeforeChild(
  parentInstance: Container | Instance,
  child: Instance | TextInstance,
  beforeChild: Instance | TextInstance,
  isPortalChild = false,
): void {
  const index = parentInstance.children.indexOf(child);
  if (index !== -1) {
    parentInstance.children.splice(index, 1);
  }

  child.parent = parentInstance;
  if (isPortalChild) {
    portalChildren.add(child);
  } else {
    portalChildren.delete(child);
  }

  const beforeIndex = parentInstance.children.indexOf(beforeChild);
  parentInstance.children.splice(beforeIndex, 0, child);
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

  portalChildren.delete(child);
  child.parent = null;
}

/**
 * Removes the container's own children, keeping attached containers and children that portals
 * placed into it.
 */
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

/** The containers attached to `parent`, in order. */
export function getAttachedContainers(parent: Container | Instance): Container[] {
  return parent.children.filter((child): child is Container => child.tag === Tag.Container);
}

/**
 * Attaches the native container to `parent` at `index` among the parent's attached containers
 * (default: last), moving it when it is already attached. Attached containers sit between the
 * parent's own children and its portal children. The caller validates `parent` and `index`.
 */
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
}

/** Detaches the native container from its parent. Does nothing when it is detached. */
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
}

/**
 * The children a tree walk sees: attached native containers are transparent, so each one is
 * replaced by its own children, in its place.
 */
export function getTreeChildren(children: HostNode[]): Array<Instance | TextInstance> {
  const result: Array<Instance | TextInstance> = [];
  for (const child of children) {
    if (child.tag === Tag.Container) {
      result.push(...getTreeChildren(child.children));
    } else {
      result.push(child);
    }
  }

  return result;
}

/**
 * The parent a tree walk sees: native containers are skipped, so it is the nearest element above
 * the node, or the root container. `null` when the node is at the top of a detached native
 * container: that content is not on screen.
 */
export function getTreeParent(node: HostNode): Container | Instance | null {
  let parent = node.parent;
  while (parent !== null && parent.tag === Tag.Container && !isRootContainer(parent)) {
    parent = parent.parent;
  }

  return parent;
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
