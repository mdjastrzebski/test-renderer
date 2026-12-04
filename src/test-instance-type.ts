import type { Fiber } from "react-reconciler";

import type { QueryOptions } from "./query-all";
import type { JsonElement } from "./to-json";

/** A node in the rendered tree - either a TestInstance or a text string. */
export type TestNode = TestInstance | string;

/**
 * Represents a rendered host node in the test renderer tree: an element React manages, or a
 * container (a `TestContainer`: `root.container` or a native container from
 * `root.createContainer`). Provides a read-only, DOM-like API for querying and inspecting the
 * tree. Each tree starts at a container; below it there are only elements and text, because
 * attached native containers are transparent: their content shows up where they are attached.
 */
export interface TestInstance {
  /**
   * The element type (e.g., "div", "span"). Empty string for the root container, and the type
   * passed to `root.createContainer` for a native container.
   */
  readonly type: string;

  /**
   * The element's props object. Empty for the root container, and the props passed to
   * `root.createContainer` for a native container.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly props: Record<string, any>;

  /**
   * The parent element, or the container at the root of the tree: attached native containers are
   * skipped. For a native container, what it is attached to. Null for the root container and for
   * a detached native container.
   */
  readonly parent: TestInstance | null;

  /**
   * Array of child nodes (elements and text strings). Attached containers are replaced by their
   * content. Hidden children are excluded by default.
   */
  readonly children: TestNode[];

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
   * `null` for containers (the root container and native containers).
   */
  readonly unstable_fiber: Fiber | null;

  /**
   * What a ref to this element receives: the `TestInstance` itself, or the value produced by the
   * `createRefValue` root option. `null` for containers.
   */
  readonly refValue: object | null;

  /**
   * Convert this node to a JSON representation suitable for snapshots.
   *
   * @returns JSON element or null if the element is hidden and hidden nodes are excluded.
   */
  toJSON(): JsonElement | null;

  /**
   * Find all descendant elements matching the predicate. Attached containers are transparent.
   *
   * @param predicate - Function that returns true for matching nodes. A type guard narrows the
   * result.
   * @param options - Optional query configuration.
   * @returns Array of matching nodes in tree order.
   */
  queryAll<T extends TestInstance>(
    predicate: (instance: TestInstance) => instance is T,
    options?: QueryOptions,
  ): T[];
  queryAll(predicate: (instance: TestInstance) => boolean, options?: QueryOptions): TestInstance[];
}
