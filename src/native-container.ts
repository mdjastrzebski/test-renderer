import { Tag } from "./constants";
import { attachNativeContainer, createNativeContainer, detachNativeContainer } from "./container";
import type { Container, Instance } from "./reconciler";
import { isRootContainer } from "./reconciler/utils";
import { resolveHostNode, TestInstance } from "./test-instance";
import { describeValue } from "./utils";

/**
 * Creates a native container: a view React does not manage, such as a cell of a native list, into
 * which React renders through `createPortal`. Test code, standing in for native code, places it
 * with `attachContainer` and `detachContainer`.
 *
 * The container is a `TestInstance`, like `root.container`: once attached, it shows up in the tree
 * as a node of its own, with the `type` and `props` passed here, and no fiber.
 *
 * It needs no root: it joins one the first time it is attached (the parent's root), or the first
 * time React renders a portal into it (the rendering root), and keeps that root. Until then it is
 * empty and detached.
 *
 * @param type - The container's `type`, as queries and `toJSON()` show it.
 * @param props - The container's `props`, copied. React never changes them.
 */
export function createContainer(type: string, props?: Record<string, unknown>): TestInstance {
  return TestInstance.fromInstance(createNativeContainer(type, props));
}

/**
 * Attaches a native container to `parent` at `index` among the parent's attached containers
 * (default: last). Moves it when it's already attached, also to another parent.
 *
 * @param container - A native container from `createContainer`.
 * @param parent - A host element or `root.container` of the same root (a `TestInstance`), or an
 * element's ref value. Not another native container.
 * @param index - Position among the parent's attached containers, from 0 to their count.
 */
export function attachContainer(
  container: TestInstance,
  parent: TestInstance | object,
  index?: number,
): void {
  const containerNode = resolveNativeContainer(container, "attachContainer(...)");
  attachNativeContainer(containerNode, () => resolveAttachParent(parent), index);
}

/**
 * Detaches a native container. Does nothing when it's detached.
 *
 * @param container - A native container from `createContainer`.
 */
export function detachContainer(container: TestInstance): void {
  detachNativeContainer(resolveNativeContainer(container, "detachContainer(...)"));
}

function isNativeContainer(node: Container | Instance | undefined): node is Container {
  return node?.tag === Tag.Container && !isRootContainer(node);
}

function resolveNativeContainer(container: unknown, method: string): Container {
  const node = container instanceof TestInstance ? resolveHostNode(container) : undefined;
  if (!isNativeContainer(node)) {
    throw new TypeError(
      `${method}: container must be a native container from createContainer, but received ${describeContainerArgument(container, node)}.`,
    );
  }

  return node;
}

function describeContainerArgument(value: unknown, node: Container | Instance | undefined): string {
  if (node?.tag === Tag.Container) {
    return "root.container";
  }

  if (node?.tag === Tag.Instance) {
    return `an element (<${node.type}>)`;
  }

  return describeValue(value);
}

function resolveAttachParent(parent: unknown): Container | Instance {
  const parentNode = resolveHostNode(parent);
  if (isNativeContainer(parentNode)) {
    throw new TypeError(
      "attachContainer(...): a container cannot be attached to another container. Attach it to an element or root.container.",
    );
  }

  if (parentNode === undefined) {
    throw new TypeError(
      `attachContainer(...): parent must be a TestInstance (an element or root.container) or a ref value of an element, but received ${describeValue(parent)}.`,
    );
  }

  return parentNode;
}
