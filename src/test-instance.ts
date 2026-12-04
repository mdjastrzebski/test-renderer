import type { Fiber } from "react-reconciler";

import { Tag } from "./constants";
import { attachNativeContainer, detachNativeContainer } from "./container";
import type { QueryOptions } from "./query-all";
import { queryAll } from "./query-all";
import type { Container, Instance } from "./reconciler";
import {
  getTreeChildren,
  getTreeParent,
  isRootContainer,
  nodeToInstanceMap,
} from "./reconciler/utils";
import type { TestInstance as PublicTestInstance, TestNode } from "./test-instance-type";
import type { JsonElement } from "./to-json";
import { containerToJson, instanceToJson } from "./to-json";
import { describeValue } from "./utils";

const nodeMap = new WeakMap<Instance | Container, HostNodeView>();
const refValueMap = new WeakMap<Instance, object | null>();
const refValuesBeingCreated = new WeakSet<Instance>();

/**
 * The read API shared by elements (`TestInstance`) and containers (`TestContainer`). Not
 * exported: the public type is the `TestInstance` interface.
 */
abstract class HostNodeView implements PublicTestInstance {
  /** @internal */
  protected readonly node: Instance | Container;

  /** @internal */
  protected constructor(node: Instance | Container) {
    this.node = node;
  }

  get type(): string {
    return this.node.type;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get props(): Record<string, any> {
    return this.node.props;
  }

  get parent(): PublicTestInstance | null {
    // A container's parent is what it's attached to. Elements skip attached containers.
    const parentNode =
      this.node.tag === Tag.Container ? this.node.parent : getTreeParent(this.node);
    if (parentNode == null) {
      return null;
    }

    return fromHostNode(parentNode);
  }

  get children(): TestNode[] {
    const shouldExcludeHiddenChildren =
      this.node.rootContainer.config.transformHiddenInstanceProps == null;

    return getTreeChildren(this.node.children)
      .filter((child) => !child.isHidden || !shouldExcludeHiddenChildren)
      .map((child) => (child.tag === Tag.Text ? child.text : fromHostNode(child)));
  }

  abstract get unstable_fiber(): Fiber | null;

  abstract get refValue(): object | null;

  toJSON(): JsonElement | null {
    return this.node.tag === Tag.Container ? containerToJson(this.node) : instanceToJson(this.node);
  }

  queryAll<T extends PublicTestInstance>(
    predicate: (instance: PublicTestInstance) => instance is T,
    options?: QueryOptions,
  ): T[];
  queryAll(
    predicate: (instance: PublicTestInstance) => boolean,
    options?: QueryOptions,
  ): PublicTestInstance[];
  queryAll(
    predicate: (instance: PublicTestInstance) => boolean,
    options?: QueryOptions,
  ): PublicTestInstance[] {
    return queryAll(this, predicate, options);
  }

  /** @internal */
  static getHostNode(view: HostNodeView): Instance | Container {
    return view.node;
  }
}

/** @internal Returns the public node for a host element or container. */
export function fromHostNode(node: Instance | Container): HostNodeView {
  return node.tag === Tag.Instance
    ? TestInstance.fromInstance(node)
    : TestContainer.fromContainer(node);
}

/**
 * Internal: a host element React manages: React creates, updates, moves and removes it. Its
 * runtime name is `TestInstance`, so snapshots of elements print as before. Not exported: the
 * public type is the `TestInstance` interface.
 */
export class TestInstance extends HostNodeView {
  /** @internal */
  declare protected readonly node: Instance;

  private constructor(instance: Instance) {
    super(instance);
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
  get unstable_fiber(): Fiber | null {
    return this.node.unstable_fiber;
  }

  /**
   * What a ref to this element receives: the `TestInstance` itself, or the value produced by the
   * `createRefValue` root option.
   */
  get refValue(): object | null {
    return TestInstance.getRefValue(this.node);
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
    TestInstance.setRefValue(instance, refValue);
    return refValue;
  }

  /** @internal */
  static setRefValue(instance: Instance, refValue: object | null): void {
    refValueMap.set(instance, refValue);
    if (refValue !== null) {
      nodeToInstanceMap.set(refValue, instance);
    }
  }

  /** @internal */
  static fromInstance(instance: Instance): TestInstance {
    const cached = nodeMap.get(instance);
    if (cached) {
      return cached as TestInstance;
    }

    const result = new TestInstance(instance);
    nodeMap.set(instance, result);
    return result;
  }
}

/**
 * A native view that holds React content. React renders into it (`root.render` for the root
 * container, `createPortal` for native containers) but never creates or moves it. Test code,
 * standing in for native code, creates native containers with `root.createContainer` and places
 * them with `attach` and `detach`.
 */
export class TestContainer extends HostNodeView {
  /** @internal */
  declare protected readonly node: Container;

  private constructor(container: Container) {
    super(container);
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
   * Attaches the container to `parent` at `index` among the parent's attached containers
   * (default: last). Moves it when it's already attached, also to another parent. Throws for the
   * root container.
   *
   * @param parent - A host element or container of the same root (a `TestInstance`), or an
   * element's ref value.
   * @param index - Position among the parent's attached containers, from 0 to their count.
   */
  attach(parent: PublicTestInstance | object, index?: number): void {
    if (isRootContainer(this.node)) {
      throw new Error("attach(...): the root container cannot be attached.");
    }

    attachNativeContainer(this.node, () => resolveAttachParent(parent), index);
  }

  /** Detaches the container. Does nothing when it's detached. Throws for the root container. */
  detach(): void {
    if (isRootContainer(this.node)) {
      throw new Error("detach(): the root container cannot be detached.");
    }

    detachNativeContainer(this.node);
  }

  /** @internal */
  static fromContainer(container: Container): TestContainer {
    const cached = nodeMap.get(container);
    if (cached) {
      return cached as TestContainer;
    }

    const result = new TestContainer(container);
    nodeMap.set(container, result);
    return result;
  }
}

/**
 * Resolves a `TestInstance` (element or container) or a ref value of a host element to its host
 * node. Returns `undefined` for anything else.
 *
 * @internal
 */
export function resolveHostNode(value: unknown): Container | Instance | undefined {
  if (value instanceof HostNodeView) {
    return HostNodeView.getHostNode(value);
  }

  if ((typeof value === "object" && value !== null) || typeof value === "function") {
    return nodeToInstanceMap.get(value);
  }

  return undefined;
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
