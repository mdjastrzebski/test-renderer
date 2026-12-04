import { createNativeContainer } from "./container";
import { TestContainer } from "./test-container";

/**
 * Creates a native container: a view React does not manage, such as a cell of a native list, into
 * which React renders through `createPortal`. Test code, standing in for native code, places it
 * with `attach` and `detach`.
 *
 * It needs no root: it joins one the first time it is attached (the parent's root), or the first
 * time React renders a portal into it (the rendering root), and keeps that root. Until then it is
 * empty and detached.
 *
 * @param type - The container's `type`, as the handle's `type` and `toJSON()` show it.
 * @param props - The container's `props`, copied. React never changes them.
 */
export function createContainer(type: string, props?: Record<string, unknown>): TestContainer {
  return TestContainer.fromContainer(createNativeContainer(type, props));
}
