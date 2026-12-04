import { attachNativeContainer, detachNativeContainer } from "./container";
import type { QueryOptions } from "./query-all";
import type { Container, Instance } from "./reconciler";
// Circular import: `test-instance.ts` imports this file. Both only use the other at call time.
import type { TestInstance, TestNode } from "./test-instance";
import { getChildren, resolveHostNode, TestInstance as TestInstanceClass } from "./test-instance";
import type { JsonElement } from "./to-json";
import { containerToJson } from "./to-json";
import { describeValue } from "./utils";

const containerMap = new WeakMap<Container, TestContainer>();

/**
 * A handle to a native container: a native view React does not manage, such as a cell of a
 * native list, into which React renders through `createPortal`. Test code, standing in for native
 * code, creates it with `root.createContainer` and places it with `attach` and `detach`.
 *
 * It is not a `TestInstance` and never shows up in the tree: once attached, it is transparent, and
 * its content shows up in `children`, `queryAll` and `toJSON()` where it is attached.
 */
export class TestContainer {
  /** @internal */
  private readonly container: Container;

  private constructor(container: Container) {
    this.container = container;
  }

  /** The type passed to `root.createContainer`. */
  get type(): string {
    return this.container.type;
  }

  /** The props passed to `root.createContainer`. React never changes them. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get props(): Record<string, any> {
    return this.container.props;
  }

  /** The element or root container this container is attached to, or `null` while detached. */
  get parent(): TestInstance | null {
    const parent = this.container.parent;
    return parent == null ? null : TestInstanceClass.fromInstance(parent);
  }

  /**
   * The content React rendered into this container through portals (elements and text strings).
   * Hidden children are excluded by default.
   */
  get children(): TestNode[] {
    return getChildren(this.container);
  }

  /** Convert this container and its content to a JSON representation. It renders like an element. */
  toJSON(): JsonElement {
    return containerToJson(this.container);
  }

  /**
   * Find all elements in this container's content matching the predicate. The container itself
   * never matches: it's not a `TestInstance`.
   *
   * @param predicate - Function that returns true for matching elements.
   * @param options - Optional query configuration. `includeSelf` has no effect.
   * @returns Array of matching elements in tree order.
   */
  queryAll(predicate: (instance: TestInstance) => boolean, options?: QueryOptions): TestInstance[] {
    return this.children.flatMap((child) =>
      typeof child === "string" ? [] : child.queryAll(predicate, { ...options, includeSelf: true }),
    );
  }

  /**
   * Attaches the container to `parent` at `index` among the parent's attached containers
   * (default: last). Moves it when it's already attached, also to another parent.
   *
   * @param parent - A host element or `root.container` of the same root (a `TestInstance`), or an
   * element's ref value. Not another container.
   * @param index - Position among the parent's attached containers, from 0 to their count.
   */
  attach(parent: TestInstance | object, index?: number): void {
    attachNativeContainer(this.container, () => resolveAttachParent(parent), index);
  }

  /** Detaches the container. Does nothing when it's detached. */
  detach(): void {
    detachNativeContainer(this.container);
  }

  /** @internal */
  static getContainer(container: TestContainer): Container {
    return container.container;
  }

  /** @internal */
  static fromContainer(container: Container): TestContainer {
    const cached = containerMap.get(container);
    if (cached) {
      return cached;
    }

    const result = new TestContainer(container);
    containerMap.set(container, result);
    return result;
  }
}

function resolveAttachParent(parent: unknown): Container | Instance {
  if (parent instanceof TestContainer) {
    throw new TypeError(
      "attach(...): a container cannot be attached to another container. Attach it to an element or root.container.",
    );
  }

  const parentNode = resolveHostNode(parent);
  if (parentNode === undefined) {
    throw new TypeError(
      `attach(...): parent must be a TestInstance (an element or root.container) or a ref value of an element, but received ${describeValue(parent)}.`,
    );
  }

  return parentNode;
}
