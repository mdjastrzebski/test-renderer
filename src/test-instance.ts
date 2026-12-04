import { Tag } from "./constants";
import type { Container, Instance } from "./reconciler";
import { getTreeChildren, getTreeParent, nodeToInstanceMap } from "./reconciler/utils";
// Circular imports: both class files import this file. They only use each other at call time.
import { TestContainer } from "./test-container";
import { TestElement } from "./test-element";

/**
 * A rendered host node in the test renderer tree: an element React manages (`TestElement`), or a
 * container (`TestContainer`: `root.container`, or a native container from
 * `root.createContainer`). Check `kind` to tell them apart.
 *
 * Each tree starts at a container. Below it there are only elements and text: attached native
 * containers are transparent, so their content shows up where they are attached.
 */
export type TestInstance = TestElement | TestContainer;

/** An item of `children`: a `TestInstance` or a text string. */
export type TestChild = TestInstance | string;

/** @internal Returns the public node for a host element or container. */
export function fromHostNode(node: Instance | Container): TestInstance {
  return node.tag === Tag.Instance
    ? TestElement.fromInstance(node)
    : TestContainer.fromContainer(node);
}

/** @internal The `parent` of an element: attached containers are skipped. */
export function getParent(node: Instance): TestInstance | null {
  const parent = getTreeParent(node);
  return parent == null ? null : fromHostNode(parent);
}

/**
 * @internal The `children` of an element or container: attached containers are replaced by their
 * content, and hidden children are left out by default.
 */
export function getChildren(node: Instance | Container): TestChild[] {
  const shouldExcludeHiddenChildren =
    node.rootContainer.config.transformHiddenInstanceProps == null;

  return getTreeChildren(node.children)
    .filter((child) => !child.isHidden || !shouldExcludeHiddenChildren)
    .map((child) => (child.tag === Tag.Text ? child.text : fromHostNode(child)));
}

/**
 * @internal Resolves a `TestInstance` (element or container) or a ref value of a host element to
 * its host node. Returns `undefined` for anything else.
 */
export function resolveHostNode(value: unknown): Container | Instance | undefined {
  if (value instanceof TestElement) {
    return TestElement.getInstance(value);
  }

  if (value instanceof TestContainer) {
    return TestContainer.getContainer(value);
  }

  if ((typeof value === "object" && value !== null) || typeof value === "function") {
    return nodeToInstanceMap.get(value);
  }

  return undefined;
}
