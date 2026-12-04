import { attachNativeContainer, detachNativeContainer } from "./container";
import type { QueryOptions } from "./query-all";
import { queryAll } from "./query-all";
import type { Container, Instance } from "./reconciler";
import { isRootContainer } from "./reconciler/utils";
// Circular import: `test-instance.ts` imports this file. Both only use the other at call time.
import type { TestChild, TestInstance } from "./test-instance";
import { fromHostNode, getChildren, resolveHostNode } from "./test-instance";
import type { JsonElement } from "./to-json";
import { containerToJson } from "./to-json";
import { describeValue } from "./utils";

const containerMap = new WeakMap<Container, TestContainer>();

/**
 * A native view that holds React content. React renders into it (`root.render` for the root
 * container, `createPortal` for native containers) but never creates or moves it. Test code,
 * standing in for native code, creates native containers with `root.createContainer` and places
 * them with `attach` and `detach`. Once attached, a native container is transparent: its content
 * shows up in the tree where it is attached.
 *
 * Exported from the package as a type only: check `kind` to tell containers from elements.
 */
export class TestContainer {
  /** @internal */
  private readonly container: Container;

  private constructor(container: Container) {
    this.container = container;
  }

  /** `"container"`: tells containers from elements, and narrows `TestInstance` to `TestContainer`. */
  get kind(): "container" {
    return "container";
  }

  /** The type passed to `root.createContainer`. Empty string for the root container. */
  get type(): string {
    return this.container.type;
  }

  /** The props passed to `root.createContainer`. Empty for the root container. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get props(): Record<string, any> {
    return this.container.props;
  }

  /**
   * What this container is attached to, or `null` for the root container and for a detached
   * native container.
   */
  get parent(): TestInstance | null {
    const parent = this.container.parent;
    return parent == null ? null : fromHostNode(parent);
  }

  /**
   * Array of child nodes (elements and text strings). Attached native containers are replaced by
   * their content. Hidden children are excluded by default.
   */
  get children(): TestChild[] {
    return getChildren(this.container);
  }

  /** `null`: containers are not React instances. */
  get unstable_fiber(): null {
    return null;
  }

  /** `null`: refs never point to a container. */
  get refValue(): null {
    return null;
  }

  /**
   * Convert this container to a JSON representation suitable for snapshots. The root container
   * renders as a fragment, a native container like an element.
   */
  toJSON(): JsonElement {
    return containerToJson(this.container);
  }

  /**
   * Find all descendant nodes matching the predicate.
   *
   * @param predicate - Function that returns true for matching nodes. A type guard narrows the
   * result, for example `(node) => node.kind === "element"`.
   * @param options - Optional query configuration.
   * @returns Array of matching nodes in tree order.
   */
  queryAll<T extends TestInstance>(
    predicate: (instance: TestInstance) => instance is T,
    options?: QueryOptions,
  ): T[];
  queryAll(predicate: (instance: TestInstance) => boolean, options?: QueryOptions): TestInstance[];
  queryAll(predicate: (instance: TestInstance) => boolean, options?: QueryOptions): TestInstance[] {
    return queryAll(this, predicate, options);
  }

  /**
   * Attaches the container to `parent` at `index` among the parent's attached containers
   * (default: last). Moves it when it's already attached, also to another parent. Throws for the
   * root container.
   *
   * @param parent - A host element or container of the same root (a `TestInstance`), or an
   * element's ref value.
   * @param index - Position among the parent's attached containers, from 0 to their count.
   */
  attach(parent: TestInstance | object, index?: number): void {
    if (isRootContainer(this.container)) {
      throw new Error("attach(...): the root container cannot be attached.");
    }

    attachNativeContainer(this.container, () => resolveAttachParent(parent), index);
  }

  /** Detaches the container. Does nothing when it's detached. Throws for the root container. */
  detach(): void {
    if (isRootContainer(this.container)) {
      throw new Error("detach(): the root container cannot be detached.");
    }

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
  const parentNode = resolveHostNode(parent);
  if (parentNode === undefined) {
    throw new TypeError(
      `attach(...): parent must be a TestInstance (an element or a container) or a ref value of an element, but received ${describeValue(parent)}.`,
    );
  }

  return parentNode;
}
