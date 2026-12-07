import type { ReactNode, ReactPortal } from "react";

import { Tag } from "./constants";
import type { Container, InternalNode } from "./reconciler";
import { TestReconciler } from "./reconciler";
import { isPortalContainer, isRootContainer } from "./reconciler/utils";
import type { TestInstance } from "./test-instance";
import { resolveInternalNode } from "./test-instance";
import { describeArgument } from "./utils";

/**
 * Renders `children` into `target`, a portal container from `createContainer`. React semantics
 * (context, state, effects) follow the portal's position in the React tree, while its host nodes
 * become children of `target`.
 *
 * Several portals into one container appear in the order they mounted; a child a portal adds later
 * goes to the end of the container.
 *
 * To render into an element or `root.container`, attach a portal container to it with
 * `attachContainer` and portal into the container.
 *
 * @param children - What to render into the target.
 * @param target - A portal container from `createContainer`.
 * @param key - Optional key for the portal. Changing it remounts the portal's content.
 */
export function createPortal(
  children: ReactNode,
  target: TestInstance,
  key?: string | null,
): ReactPortal {
  const container = resolvePortalTarget(target);
  if (container.root?.isUnmounted) {
    throw new Error("createPortal(...): the target belongs to a root that has been unmounted.");
  }

  return TestReconciler.createPortal(children, container, null, key ?? null);
}

function resolvePortalTarget(target: unknown): Container {
  const node = resolveInternalNode(target);
  if (isPortalContainer(node)) {
    return node;
  }

  throw new TypeError(
    `createPortal(...): target must be a portal container from createContainer, but received ${describeArgument(target, node)}.${describePortalTargetHint(node)}`,
  );
}

function describePortalTargetHint(node: InternalNode | undefined): string {
  if (isRootContainer(node)) {
    return " Attach a portal container to root.container with attachContainer and portal into the container.";
  }

  if (node?.tag === Tag.Instance) {
    return " Attach a portal container to the element with attachContainer and portal into the container.";
  }

  return "";
}
