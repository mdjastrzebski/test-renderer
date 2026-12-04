import { Tag } from "./constants";
import type { Container, Instance, PortalContainer, Props } from "./reconciler";
import {
  attachContainerToParent,
  deletedInstances,
  detachContainerFromParent,
  getAttachedContainers,
  getRootContainer,
  unmountedContainers,
} from "./reconciler/utils";

const containersByRoot = new WeakMap<Container, Container[]>();

/**
 * @internal Creates a detached native container with no root. It joins a root the first time it
 * is attached (the parent's root) or React renders a portal into it (the rendering root).
 */
export function createNativeContainer(type: string, props: Props | undefined): Container {
  return {
    tag: Tag.Container,
    type,
    props: { ...props },
    parent: null,
    children: [],
    rootContainer: null,
    isHidden: false,
    config: {},
  };
}

/**
 * @internal Makes `rootContainer` the native container's root, if it has none yet. Throws if it
 * already belongs to another root, or `rootContainer` has been unmounted.
 */
export function bindContainerToRoot(
  container: Container,
  rootContainer: Container,
  method: string,
): void {
  if (container.rootContainer === rootContainer) {
    return;
  }

  if (container.rootContainer !== null) {
    throw new Error(`${method}: the container belongs to a different root.`);
  }

  if (unmountedContainers.has(rootContainer)) {
    throw new Error(`${method}: the root has been unmounted.`);
  }

  container.rootContainer = rootContainer;
  container.config = rootContainer.config;

  let containers = containersByRoot.get(rootContainer);
  if (containers === undefined) {
    containers = [];
    containersByRoot.set(rootContainer, containers);
  }
  containers.push(container);
}

/**
 * @internal Gives a portal the root React is rendering it from. A native container target with no
 * root yet joins that root. Throws when the target belongs to another root.
 */
export function bindPortalToRoot(portal: PortalContainer, rootContainer: Container): void {
  const target = portal.target;
  if (target.tag === Tag.Container && target.rootContainer === null) {
    bindContainerToRoot(target, rootContainer, "createPortal(...)");
  }

  if (target.rootContainer !== rootContainer) {
    throw new Error(
      "createPortal(...): the target belongs to a different root. Portal into an element or container of the root rendering the portal.",
    );
  }

  portal.rootContainer = rootContainer;
  portal.config = rootContainer.config;
}

/**
 * @internal Attaches a native container to the parent `resolveParent` returns, after checking
 * that the root is mounted, the parent is valid and `index` is in range. A container with no root
 * yet joins the parent's root.
 */
export function attachNativeContainer(
  container: Container,
  resolveParent: () => Container | Instance,
  index: number | undefined,
): void {
  if (container.rootContainer !== null && unmountedContainers.has(container.rootContainer)) {
    throw new Error("attachContainer(...): the container's root has been unmounted.");
  }

  const parentNode = resolveParent();
  assertValidParent(container, parentNode);
  assertValidIndex(container, parentNode, index);
  bindContainerToRoot(container, getRootContainer(parentNode), "attachContainer(...)");
  attachContainerToParent(container, parentNode, index);
}

/**
 * @internal Detaches a native container. Does nothing when it's detached, also after the root
 * unmounts: `root.unmount()` detaches every container before React runs effect cleanups, and a
 * cleanup that detaches its cell must not throw.
 */
export function detachNativeContainer(container: Container): void {
  detachContainerFromParent(container);
}

/** @internal Detaches every native container that joined `rootContainer`. */
export function detachRootContainers(rootContainer: Container): void {
  for (const container of containersByRoot.get(rootContainer) ?? []) {
    detachContainerFromParent(container);
  }
  containersByRoot.delete(rootContainer);
}

function assertValidParent(container: Container, parentNode: Container | Instance): void {
  if (container.rootContainer !== null && parentNode.rootContainer !== container.rootContainer) {
    throw new Error("attachContainer(...): parent belongs to a different root.");
  }

  if (parentNode.rootContainer !== null && unmountedContainers.has(parentNode.rootContainer)) {
    throw new Error("attachContainer(...): the parent's root has been unmounted.");
  }

  if (parentNode.tag === Tag.Instance && deletedInstances.has(parentNode)) {
    throw new Error("attachContainer(...): parent is an element React has removed.");
  }

  for (let node: Container | Instance | null = parentNode; node !== null; node = node.parent) {
    if (node === container) {
      throw new Error(
        "attachContainer(...): a container cannot be attached to itself or to one of its descendants.",
      );
    }
  }
}

function assertValidIndex(
  container: Container,
  parentNode: Container | Instance,
  index: number | undefined,
): void {
  if (index === undefined) {
    return;
  }

  const count = getAttachedContainers(parentNode).filter((other) => other !== container).length;
  if (!Number.isInteger(index) || index < 0 || index > count) {
    throw new RangeError(
      `attachContainer(...): index must be an integer between 0 and ${String(count)}, but received ${String(index)}.`,
    );
  }
}
