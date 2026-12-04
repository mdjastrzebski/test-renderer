import { Tag } from "./constants";
import type { Container, HostNode, Instance, TextInstance } from "./reconciler";
import { getTreeChildren } from "./reconciler/utils";

/** A node in the JSON representation - either a JsonElement or a text string. */
export type JsonNode = JsonElement | string;

/**
 * JSON representation of a rendered element, compatible with react-test-renderer format.
 */
export type JsonElement = {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  props: Record<string, any>;
  children: JsonNode[];
  $$typeof: symbol;
};

/**
 * Renders a container at the root of a tree: the root container as `<>{...}</>` (empty `type` and
 * `props`), a detached native container like an element. An attached container never renders: its
 * content renders in its place (see `childrenToJson`). Containers are never hidden.
 */
export function containerToJson(container: Container): JsonElement {
  const { children: _children, ...restProps } = container.props;

  return {
    type: container.type,
    props: restProps,
    children: childrenToJson(container.children),
    $$typeof: Symbol.for("react.test.json"),
  };
}

export function instanceToJson(instance: Instance): JsonElement | null {
  const shouldExcludeHidden = instance.rootContainer.config.transformHiddenInstanceProps == null;
  if (instance.isHidden && shouldExcludeHidden) {
    return null;
  }

  // We don't include the `children` prop in JSON.
  // Instead, we will include the actual rendered children.
  const { children: _children, ...restProps } = instance.props;

  return {
    type: instance.type,
    props: restProps,
    children: childrenToJson(instance.children),
    $$typeof: Symbol.for("react.test.json"),
  };
}

export function textInstanceToJson(instance: TextInstance): string | null {
  const shouldExcludeHidden = instance.rootContainer.config.transformHiddenInstanceProps == null;
  if (instance.isHidden && shouldExcludeHidden) {
    return null;
  }

  return instance.text;
}

export function childrenToJson(children: HostNode[]): JsonNode[] {
  const result = [];

  // Attached containers are transparent: their content renders in their place.
  for (const child of getTreeChildren(children)) {
    if (child.tag === Tag.Instance) {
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
