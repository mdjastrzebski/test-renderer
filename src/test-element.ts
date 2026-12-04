import type { Fiber } from "react-reconciler";

import type { QueryOptions } from "./query-all";
import { queryAll } from "./query-all";
import type { Instance } from "./reconciler";
import { nodeToInstanceMap } from "./reconciler/utils";
// Circular import: `test-instance.ts` imports this file. Both only use the other at call time.
import type { TestChild, TestInstance } from "./test-instance";
import { getChildren, getParent } from "./test-instance";
import type { JsonElement } from "./to-json";
import { instanceToJson } from "./to-json";

const instanceMap = new WeakMap<Instance, TestElement>();
const refValueMap = new WeakMap<Instance, object | null>();
const refValuesBeingCreated = new WeakSet<Instance>();

/**
 * A host element React manages, such as `div` or `View`. Exported from the package as a type
 * only: check `kind` to tell elements from containers.
 */
export class TestElement {
  /** @internal */
  private readonly instance: Instance;

  private constructor(instance: Instance) {
    this.instance = instance;
  }

  /** `"element"`: tells elements from containers, and narrows `TestInstance` to `TestElement`. */
  get kind(): "element" {
    return "element";
  }

  /** The element type (e.g., "div", "View"). */
  get type(): string {
    return this.instance.type;
  }

  /** The element's props object. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get props(): Record<string, any> {
    return this.instance.props;
  }

  /**
   * The parent element, or the container at the root of the tree. Attached native containers are
   * skipped: they're transparent.
   */
  get parent(): TestInstance | null {
    return getParent(this.instance);
  }

  /**
   * Array of child nodes (elements and text strings). Attached native containers are replaced by
   * their content. Hidden children are excluded by default.
   */
  get children(): TestChild[] {
    return getChildren(this.instance);
  }

  /**
   * Access to the underlying React Fiber node. This is an unstable API that exposes
   * internal react-reconciler structures which may change without warning in future
   * React versions. Use with caution and only when absolutely necessary.
   *
   * The returned fiber may be either the current fiber or its `alternate`. When React
   * bails out of a subtree, `.return` pointers inside it may also lead to outdated
   * ancestor copies, so ancestors' `memoizedProps` read this way can be stale. Resolve
   * the current copy at each step if you need up-to-date props.
   */
  get unstable_fiber(): Fiber {
    return this.instance.unstable_fiber;
  }

  /**
   * What a ref to this element receives: the `TestElement` itself, or the value produced by the
   * `createRefValue` root option.
   */
  get refValue(): object | null {
    return TestElement.getRefValue(this.instance);
  }

  /**
   * Convert this element to a JSON representation suitable for snapshots.
   *
   * @returns JSON element or null if the element is hidden and hidden nodes are excluded.
   */
  toJSON(): JsonElement | null {
    return instanceToJson(this.instance);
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

  /** @internal */
  static getInstance(element: TestElement): Instance {
    return element.instance;
  }

  /** @internal */
  static getRefValue(instance: Instance): object | null {
    const cached = refValueMap.get(instance);
    if (cached !== undefined) {
      return cached;
    }

    if (refValuesBeingCreated.has(instance)) {
      throw new Error(
        `createRefValue must not read refValue of the element it is creating (<${instance.type}>).`,
      );
    }

    const testElement = TestElement.fromInstance(instance);
    let created: unknown;
    refValuesBeingCreated.add(instance);
    try {
      created = instance.rootContainer.config.createRefValue?.(testElement);
    } finally {
      refValuesBeingCreated.delete(instance);
    }
    if (
      created !== undefined &&
      created !== null &&
      typeof created !== "object" &&
      typeof created !== "function"
    ) {
      throw new TypeError(
        `createRefValue must return an object, null, or undefined, but returned ${typeof created} for <${instance.type}>.`,
      );
    }

    const refValue = created === undefined ? testElement : created;
    refValueMap.set(instance, refValue);
    if (refValue !== null) {
      nodeToInstanceMap.set(refValue, instance);
    }
    return refValue;
  }

  /** @internal */
  static fromInstance(instance: Instance): TestElement {
    const cached = instanceMap.get(instance);
    if (cached) {
      return cached;
    }

    const result = new TestElement(instance);
    instanceMap.set(instance, result);
    return result;
  }
}
