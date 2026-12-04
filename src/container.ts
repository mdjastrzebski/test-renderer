import { Tag } from "./constants";
import type { Container, Instance, Props } from "./reconciler";
import {
  attachContainerToParent,
  deletedInstances,
  detachContainerFromParent,
  getAttachedContainers,
  unmountedContainers,
} from "./reconciler/utils";

const containersByRoot = new WeakMap<Container, Container[]>();

/** @internal Creates a detached native container owned by `rootContainer`. */
export function createNativeContainer(
  rootContainer: Container,
  type: string,
  props: Props | undefined,
): Container {
  const container: Container = {
    tag: Tag.Container,
    type,
    props: { ...props },
    parent: null,
    children: [],
    rootContainer,
    isHidden: false,
    config: rootContainer.config,
  };

  let containers = containersByRoot.get(rootContainer);
  if (containers === undefined) {
    containers = [];
    containersByRoot.set(rootContainer, containers);
  }
  containers.push(container);

  return container;
}

/**
 * @internal Attaches a native container to the parent `resolveParent` returns, after checking
 * that the root is mounted, the parent is valid and `index` is in range.
 */
export function attachNativeContainer(
  container: Container,
  resolveParent: () => Container | Instance,
  index: number | undefined,
): void {
  assertRootMounted(container, "attach(...)");
  const parentNode = resolveParent();
  assertValidParent(container, parentNode);
  assertValidIndex(container, parentNode, index);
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

/** @internal Detaches every native container `rootContainer` created. */
export function detachRootContainers(rootContainer: Container): void {
  for (const container of containersByRoot.get(rootContainer) ?? []) {
    detachContainerFromParent(container);
  }
  containersByRoot.delete(rootContainer);
}

function assertRootMounted(container: Container, method: string): void {
  if (unmountedContainers.has(container.rootContainer)) {
    throw new Error(`${method}: the container's root has been unmounted.`);
  }
}

function assertValidParent(container: Container, parentNode: Container | Instance): void {
  if (parentNode.rootContainer !== container.rootContainer) {
    throw new Error("attach(...): parent belongs to a different root.");
  }

  if (parentNode.tag === Tag.Instance && deletedInstances.has(parentNode)) {
    throw new Error("attach(...): parent is an element React has removed.");
  }

  for (let node: Container | Instance | null = parentNode; node !== null; node = node.parent) {
    if (node === container) {
      throw new Error(
        "attach(...): a container cannot be attached to itself or to one of its descendants.",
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
      `attach(...): index must be an integer between 0 and ${String(count)}, but received ${String(index)}.`,
    );
  }
}
