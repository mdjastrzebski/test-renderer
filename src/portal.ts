import type { ReactNode, ReactPortal } from "react";

import { Tag } from "./constants";
import type { Container } from "./reconciler";
import { TestReconciler } from "./reconciler";
import { isNativeContainer, isRootContainer, unmountedRoots } from "./reconciler/utils";
import type { TestInstance } from "./test-instance";
import { resolveHostNode } from "./test-instance";
import { describeValue } from "./utils";

/**
 * Renders `children` into `target`, a native container from `createContainer`. React semantics
 * (context, state, effects) follow the portal's position in the React tree, while its host nodes
 * become children of `target`.
 *
 * Several portals into one container appear in the order they mounted; a child a portal adds later
 * goes to the end of the container.
 *
 * To render into an element or `root.container`, attach a native container to it with
 * `attachContainer` and portal into the container.
 *
 * @param children - What to render into the target.
 * @param target - A native container from `createContainer`.
 * @param key - Optional key for the portal. Changing it remounts the portal's content.
 */
export function createPortal(
  children: ReactNode,
  target: TestInstance,
  key?: string | null,
): ReactPortal {
  const container = resolvePortalTarget(target);
  // `null` for a native container with no root yet: it joins one when React renders the portal.
  const rootContainer = container.rootContainer;
  if (rootContainer !== null && unmountedRoots.has(rootContainer)) {
    throw new Error("createPortal(...): the target belongs to a root that has been unmounted.");
  }

  // @types/react-reconciler declares its own `ReactPortal`; React's is what JSX accepts, and the
  // type `react-dom`'s `createPortal` returns.
  return TestReconciler.createPortal(
    children,
    container,
    null,
    key ?? null,
  ) as unknown as ReactPortal;
}

function resolvePortalTarget(target: unknown): Container {
  const hostNode = resolveHostNode(target);
  if (isNativeContainer(hostNode)) {
    return hostNode;
  }

  let received = describeValue(target);
  let hint = "";
  if (isRootContainer(hostNode)) {
    received = "root.container";
    hint =
      " Attach a native container to root.container with attachContainer and portal into the container.";
  } else if (hostNode?.tag === Tag.Instance) {
    received = `an element (<${hostNode.type}>)`;
    hint =
      " Attach a native container to the element with attachContainer and portal into the container.";
  }

  throw new TypeError(
    `createPortal(...): target must be a native container from createContainer, but received ${received}.${hint}`,
  );
}
