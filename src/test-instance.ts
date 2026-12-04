import type { Fiber } from "react-reconciler";

import { Tag } from "./constants";
import type { QueryOptions } from "./query-all";
import { queryAll } from "./query-all";
import type { Container, Instance } from "./reconciler";
import { getTreeChildren, getTreeParent, nodeToInstanceMap } from "./reconciler/utils";
// Circular import: `test-container.ts` imports this file. Both only use the other at call time.
import { TestContainer } from "./test-container";
import type { JsonElement } from "./to-json";
import { containerToJson, instanceToJson } from "./to-json";

/** A node in the rendered tree - either a TestInstance or a text string. */
export type TestNode = TestInstance | string;

const instanceMap = new WeakMap<Instance | Container, TestInstance>();
const refValueMap = new WeakMap<Instance, object | null>();
const refValuesBeingCreated = new WeakSet<Instance>();

/**
 * Represents a rendered host element in the test renderer tree, or the root container
 * (`root.container`). Provides a DOM-like API for querying and inspecting rendered components.
 *
 * Native containers (`createContainer`) are not part of the tree: once attached, they're
 * transparent, and their content shows up where they are attached.
 */
export class TestInstance {
  private instance: Instance | Container;

  private constructor(instance: Instance | Container) {
    this.instance = instance;
  }

  /** The element type (e.g., "div", "span"). Empty string for the root container. */
  get type(): string {
    return this.instance.type;
  }

  /** The element's props object. Empty for the root container. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get props(): Record<string, any> {
    return this.instance.props;
  }

  /**
   * The parent element, or the root container. `null` for the root container, and for the
   * top-level content of a detached native container, which is not on screen.
   */
  get parent(): TestInstance | null {
    const parent = getTreeParent(this.instance);
    return parent == null ? null : TestInstance.fromInstance(parent);
  }

  /**
   * Array of child nodes (elements and text strings). Attached native containers are replaced by
   * their content. Hidden children are excluded by default.
   */
  get children(): TestNode[] {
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
   *
   * @returns The Fiber node for this instance, or null if this is the root container.
   */
  get unstable_fiber(): Fiber | null {
    return this.instance.tag === Tag.Instance ? this.instance.unstable_fiber : null;
  }

  /**
   * What a ref to this element receives: the `TestInstance` itself, or the value produced by the
   * `createRefValue` root option. `null` for the root container.
   */
  get refValue(): object | null {
    return this.instance.tag === Tag.Instance ? TestInstance.getRefValue(this.instance) : null;
  }

  /**
   * Convert this element to a JSON representation suitable for snapshots.
   *
   * @returns JSON element or null if the element is hidden and hidden nodes are excluded.
   */
  toJSON(): JsonElement | null {
    return this.instance.tag === Tag.Container
      ? containerToJson(this.instance)
      : instanceToJson(this.instance);
  }

  /**
   * Find all descendant elements matching the predicate.
   *
   * @param predicate - Function that returns true for matching elements.
   * @param options - Optional query configuration.
   * @returns Array of matching elements.
   */
  queryAll(predicate: (instance: TestInstance) => boolean, options?: QueryOptions): TestInstance[] {
    return queryAll(this, predicate, options);
  }

  /** @internal */
  static getHostNode(testInstance: TestInstance): Instance | Container {
    return testInstance.instance;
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

    const testInstance = TestInstance.fromInstance(instance);
    let created: unknown;
    refValuesBeingCreated.add(instance);
    try {
      created = instance.rootContainer.config.createRefValue?.(testInstance);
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

    const refValue = created === undefined ? testInstance : created;
    refValueMap.set(instance, refValue);
    if (refValue !== null) {
      nodeToInstanceMap.set(refValue, instance);
    }
    return refValue;
  }

  /**
   * @internal Wraps a host element or the root container. Never called for a native container:
   * the tree helpers skip them.
   */
  static fromInstance(instance: Instance | Container): TestInstance {
    const testInstance = instanceMap.get(instance);
    if (testInstance) {
      return testInstance;
    }

    const result = new TestInstance(instance);
    instanceMap.set(instance, result);
    return result;
  }
}

/**
 * @internal The `children` of an element or container: attached native containers are replaced
 * by their content, and hidden children are left out by default.
 */
export function getChildren(node: Instance | Container): TestNode[] {
  // A native container with no root yet has no children, so its missing config doesn't matter.
  const shouldExcludeHiddenChildren =
    node.rootContainer?.config.transformHiddenInstanceProps == null;

  return getTreeChildren(node.children)
    .filter((child) => !child.isHidden || !shouldExcludeHiddenChildren)
    .map((child) => (child.tag === Tag.Text ? child.text : TestInstance.fromInstance(child)));
}

/**
 * @internal Resolves a `TestInstance`, a `TestContainer` or a ref value of a host element to its
 * host node. Returns `undefined` for anything else.
 */
export function resolveHostNode(value: unknown): Container | Instance | undefined {
  if (value instanceof TestInstance) {
    return TestInstance.getHostNode(value);
  }

  if (value instanceof TestContainer) {
    return TestContainer.getContainer(value);
  }

  if ((typeof value === "object" && value !== null) || typeof value === "function") {
    return nodeToInstanceMap.get(value);
  }

  return undefined;
}
