import type { TestInstance } from "./test-instance";

/**
 * Options for querying elements in the rendered tree.
 */
export interface QueryOptions {
  /** Include the instance itself in the results if it matches the predicate. Defaults to false. */
  includeSelf?: boolean;

  /** Exclude any ancestors of deepest matched instances even if they match the predicate. Defaults to false. */
  matchDeepestOnly?: boolean;
}

export function queryAll(
  instance: TestInstance,
  predicate: (instance: TestInstance) => boolean,
  options?: QueryOptions,
): TestInstance[] {
  const includeSelf = options?.includeSelf ?? false;
  const matchDeepestOnly = options?.matchDeepestOnly ?? false;

  const matchingDescendants: TestInstance[] = [];

  instance.children.forEach((child) => {
    if (typeof child === "string") {
      return;
    }

    matchingDescendants.push(...queryAll(child, predicate, { ...options, includeSelf: true }));
  });

  const isShadowedByDeeperMatch = matchDeepestOnly && matchingDescendants.length > 0;
  if (includeSelf && !isShadowedByDeeperMatch && predicate(instance)) {
    return [instance, ...matchingDescendants];
  }

  return matchingDescendants;
}
