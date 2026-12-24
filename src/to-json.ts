import { Tag } from "./constants";
import type { Container, Instance, InternalNode, TextInstance } from "./reconciler";
import { isRootContainer } from "./reconciler/utils";

/** A node in the JSON representation - either a JsonElement or a text string. */
export type JsonNode = JsonElement | string;

/**
 * JSON representation of a rendered element, compatible with react-test-renderer format.
 */
export type JsonElement = {
  type: string;
  // oxlint-disable-next-line typescript/no-explicit-any -- props can have any type, and callers read them without casts
  props: Record<string, any>;
  children: JsonNode[];
  $$typeof: symbol;
};

export function containerToJson(container: Container): JsonElement {
  const { children: _children, ...restProps } = container.props;

  return {
    type: container.type,
    props: isRootContainer(container) ? {} : restProps,
    children: childrenToJson(container.children),
    $$typeof: Symbol.for("react.test.json"),
  };
}

export function instanceToJson(instance: Instance): JsonElement | null {
  const shouldExcludeHidden = instance.root.config.transformHiddenInstanceProps == null;
  if (instance.isHidden && shouldExcludeHidden) {
    return null;
  }

  const { children: _childrenProp, ...propsWithoutChildren } = instance.props;

  return {
    type: instance.type,
    props: propsWithoutChildren,
    children: childrenToJson(instance.children),
    $$typeof: Symbol.for("react.test.json"),
  };
}

export function textInstanceToJson(instance: TextInstance): string | null {
  const shouldExcludeHidden = instance.root.config.transformHiddenInstanceProps == null;
  if (instance.isHidden && shouldExcludeHidden) {
    return null;
  }

  return instance.text;
}

export function childrenToJson(children: InternalNode[]): JsonNode[] {
  const result = [];

  for (const child of children) {
    if (child.tag === Tag.Container) {
      result.push(containerToJson(child));
    } else if (child.tag === Tag.Instance) {
      const renderedChild = instanceToJson(child);
      if (renderedChild != null) {
        result.push(renderedChild);
      }
    } else {
      const renderedChild = textInstanceToJson(child);
      if (renderedChild != null) {
        result.push(renderedChild);
      }
    }
  }

  return result;
}
