export { attachContainer, createContainer, detachContainer } from "./container";
export { flushSync } from "./flush-sync";
export { createPortal } from "./portal";
export { createRoot } from "./renderer";

export type { ErrorHandler, ErrorInfo, Root, RootOptions } from "./renderer";
export type {
  CreateRefValue,
  ElementValidationInfo,
  TextValidationInfo,
  ValidationParent,
} from "./reconciler";
export type { TestInstance, TestNode } from "./test-instance";
export type { JsonElement, JsonNode } from "./to-json";
export type { QueryOptions } from "./query-all";

/**
 * React Fiber type from react-reconciler. Exported for advanced use cases only.
 * This type represents internal React structures that may change without warning.
 * Prefer using the stable TestInstance API instead.
 */
export type { Fiber } from "react-reconciler";
