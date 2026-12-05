import { Tag } from "./constants";
import type { InternalNode } from "./reconciler";
import { isRootContainer } from "./reconciler/utils";

export function formatComponentList(names: string[]): string {
  if (names.length === 0) {
    return "";
  }

  if (names.length === 1) {
    return `<${names[0]}>`;
  }

  if (names.length === 2) {
    return `<${names[0]}> or <${names[1]}>`;
  }

  const allButLast = names.slice(0, -1);
  const last = names[names.length - 1];

  return `${allButLast.map((name) => `<${name}>`).join(", ")}, or <${last}>`;
}

export function describeValue(value: unknown): string {
  if (value === null) {
    return "null";
  }

  if (typeof value === "object") {
    return `an object (${Object.prototype.toString.call(value)})`;
  }

  return `a ${typeof value}`;
}

export function describeArgument(value: unknown, node: InternalNode | undefined): string {
  if (isRootContainer(node)) {
    return "root.container";
  }

  if (node?.tag === Tag.Instance) {
    return `an element (<${node.type}>)`;
  }

  return describeValue(value);
}

export function formatTextOutsideTextComponentMessage(
  text: string,
  componentTypes: string[],
  parentType: string,
): string {
  return `Invariant Violation: Text strings must be rendered within a ${formatComponentList(componentTypes)} component. Detected attempt to render "${text}" string within a <${parentType}> component.`;
}
