import { Tag } from "../constants";
import type { Container, PortalContainer } from "./types";
import { detachContainerFromParent, unmountedContainers } from "./utils";

/**
 * Lazy root binding. Native containers start with no root; they join one the first time they are
 * attached or React renders a portal into them. Portals join the root rendering them.
 */

const containersByRoot = new WeakMap<Container, Container[]>();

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

/** @internal Detaches every native container that joined `rootContainer`. */
export function detachRootContainers(rootContainer: Container): void {
  for (const container of containersByRoot.get(rootContainer) ?? []) {
    detachContainerFromParent(container);
  }
  containersByRoot.delete(rootContainer);
}
