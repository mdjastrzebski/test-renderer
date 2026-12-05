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
 * Host nodes that a portal placed into their parent. A parent's children list its own React
 * children first, then its attached native containers, then portal children, so each group can
 * change without moving the others.
 */
const portalChildren = new WeakSet<Instance | TextInstance>();

/**
 * Root containers that have been unmounted. Portals into their nodes, and attaching native
 * containers to them, are rejected.
 */
export const unmountedRoots = new WeakSet<Container>();

/**
 * Host instances React has deleted. Native containers can't be attached to them. React's removal
 * marks a whole removed subtree in the mutation phase (`removeChildFromParent`), so layout effects
 * and ref callbacks of the same commit already see it; `detachDeletedInstance` marks them again.
 */
export const deletedInstances = new WeakSet<Instance>();

/**
 * The attached native containers of each root, so `root.unmount()` can detach them.
 */
const attachedContainers = new WeakMap<Container, Set<Container>>();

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

/**
 * Creates a native container. It has no root until it's first attached or rendered into.
 */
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

/** Whether the node is a root container: the container React renders into. */
export function isRootContainer(node: HostNode | undefined): node is Container {
  return node?.tag === Tag.Container && node.rootContainer === node;
}

/** Whether the node is a native container, not a root container. */
export function isNativeContainer(node: HostNode | undefined): node is Container {
  return node?.tag === Tag.Container && node.rootContainer !== node;
}

/**
 * Makes `rootContainer` the root of a native container that has none yet. The caller checks that
 * the container may join it.
 */
export function bindContainerToRoot(container: Container, rootContainer: Container): void {
  if (container.rootContainer === null) {
    container.rootContainer = rootContainer;
    container.config = rootContainer.config;
  }
}

/**
 * Marks the root as unmounted and detaches its native containers. `root.unmount()` calls it
 * before React runs effect cleanups, so a cleanup that detaches its container does nothing.
 */
export function markRootUnmounted(rootContainer: Container): void {
  unmountedRoots.add(rootContainer);
  for (const container of [...(attachedContainers.get(rootContainer) ?? [])]) {
    detachContainerFromParent(container);
  }
}

/**
 * Resolves a `containerInfo` React passed in to the node whose children it changes.
 */
export function getContainerTarget(container: HostContainer): Container | Instance {
  return container.tag === Tag.PortalContainer ? container.target : container;
}

/**
 * Resolves a `containerInfo` React passed in, or a host node, to the root container whose config
 * applies. A native container target has a root by the time React creates the portal's children:
 * `getRootHostContext` binds it when React enters the portal.
 */
export function getRootContainer(node: HostContainer | Instance): Container {
  const rootContainer = (node.tag === Tag.PortalContainer ? node.target : node).rootContainer;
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
 * Removes the child from the parent's list of children, and marks it and its React subtree as
 * deleted.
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

  markDeleted(child);
  child.parent = null;
}

/**
 * Removes the container's own children, keeping its attached containers and the children portals
 * placed into it: their portals remove them.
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

/** The native containers attached to `parent`, in order. */
export function getAttachedContainers(parent: Container | Instance): Container[] {
  return parent.children.filter((child) => child.tag === Tag.Container);
}

/**
 * Attaches the native container to `parent` at `index` among the parent's attached containers
 * (default: last), moving it when it is already attached. The caller validates `parent` and
 * `index`, and binds the container to the parent's root first.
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

  const rootContainer = getRootContainer(container);
  let attached = attachedContainers.get(rootContainer);
  if (attached === undefined) {
    attached = new Set();
    attachedContainers.set(rootContainer, attached);
  }
  attached.add(container);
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
  if (container.rootContainer !== null) {
    attachedContainers.get(container.rootContainer)?.delete(container);
  }
}

/**
 * Marks the instance and its own React children, recursively, as deleted. Attached containers and
 * portal children are skipped: React doesn't delete them with the node they're in.
 */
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

/**
 * Whether the node is one of its parent's own React children, not an attached container or a
 * portal child.
 */
function isOwnChild(node: HostNode): boolean {
  return node.tag !== Tag.Container && !portalChildren.has(node);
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
