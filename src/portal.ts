import type { ReactNode, ReactPortal } from "react";

import { Tag } from "./constants";
import type { Container, Instance, PortalContainer } from "./reconciler";
import { TestReconciler } from "./reconciler";
import { unmountedContainers } from "./reconciler/utils";
import type { TestContainer } from "./test-container";
import type { TestInstance } from "./test-instance";
import { resolveHostNode } from "./test-instance";
import { describeValue } from "./utils";

const portalContainers = new WeakMap<Container | Instance, PortalContainer>();

/**
 * Render `children` into `target`, a host element, a native container or `root.container` of the
 * root rendering the portal. React semantics (context, state, effects, events of the React tree) follow the portal's
 * position in the React tree, while its host elements become children of `target`.
 *
 * Portal children come after the target's own children. Several portals into one target appear in
 * the order they mounted; a child a portal adds later goes to the end of the target.
 *
 * @param children - What to render into the target.
 * @param target - A `TestInstance` (an element, for example found by a query or received from a
 * ref, or `root.container`), a `TestContainer` from `createContainer`, or the value a ref
 * received from the `createRefValue` root option.
 * @param key - Optional key for the portal. Changing it remounts the portal's content.
 */
export function createPortal(
  children: ReactNode,
  target: TestInstance | TestContainer | object,
  key?: string | null,
): ReactPortal {
  const hostNode = resolvePortalTarget(target);
  // `null` for a native container with no root yet: it joins one when React renders the portal.
  const rootContainer = hostNode.rootContainer;
  if (rootContainer !== null && unmountedContainers.has(rootContainer)) {
    throw new Error("createPortal(...): the target belongs to a root that has been unmounted.");
  }

  let portalContainer = portalContainers.get(hostNode);
  if (portalContainer === undefined) {
    portalContainer = {
      tag: Tag.PortalContainer,
      target: hostNode,
      rootContainer,
      config: rootContainer?.config ?? {},
    };
    portalContainers.set(hostNode, portalContainer);
  }

  // @types/react-reconciler declares its own `ReactPortal`; React's is what JSX accepts, and the
  // type `react-dom`'s `createPortal` returns.
  return TestReconciler.createPortal(
    children,
    portalContainer,
    null,
    key ?? null,
  ) as unknown as ReactPortal;
}

function resolvePortalTarget(target: unknown): Container | Instance {
  const hostNode = resolveHostNode(target);
  if (hostNode !== undefined) {
    return hostNode;
  }

  throw new TypeError(
    `createPortal(...): target must be a TestInstance (an element or root.container), a TestContainer, or a ref value of an element, but received ${describeValue(target)}.`,
  );
}
