import { beforeEach, expect, test } from "@jest/globals";
import type { Fiber } from "react-reconciler";

import type { TestContainer, TestElement, TestInstance } from "../index";
import { createRoot } from "../renderer";
import { getRootInstance, renderWithAct } from "../test-utils/render";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

test("root.container is a container", async () => {
  const renderer = createRoot();
  await renderWithAct(renderer, <div>Hello!</div>);

  const container = renderer.container;
  expect(container.kind).toBe("container");
  expect(container).toBe(renderer.container);
  expect(container.type).toBe("");
  expect(container.props).toEqual({});
  expect(container.parent).toBeNull();
  expect(container.unstable_fiber).toBeNull();
  expect(container.refValue).toBeNull();
  expect(container.toJSON()).toMatchInlineSnapshot(`
    <>
      <div>
        Hello!
      </div>
    </>
  `);
});

test("elements have kind 'element'", async () => {
  const renderer = createRoot();
  await renderWithAct(renderer, <div>Hello!</div>);

  const root = getRootInstance(renderer);
  expect(root.kind).toBe("element");
  expect(root.parent?.kind).toBe("container");
  expect(root.parent).toBe(renderer.container);
});

test("an element's parent is the root container before root.container is read", async () => {
  let element: TestElement | null = null;
  const renderer = createRoot();
  await renderWithAct(
    renderer,
    <div
      ref={(node) => {
        element = node as unknown as TestElement;
      }}
    />,
  );

  expect(element!.parent?.kind).toBe("container");
  expect(element!.parent).toBe(renderer.container);
});

test("raw snapshots of root.container print its JSON", async () => {
  const renderer = createRoot();
  await renderWithAct(renderer, <div id="a">Hello!</div>);

  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div
        id="a"
      >
        Hello!
      </div>
    </>
  `);
});

test("kind narrows TestInstance", async () => {
  const renderer = createRoot();
  await renderWithAct(renderer, <div />);

  const node = renderer.container.children[0] as TestInstance;
  if (node.kind === "element") {
    // Type-level check: `kind` narrows to `TestElement`, whose fiber is never null.
    const fiber: Fiber = node.unstable_fiber;
    expect(fiber).toBeTruthy();
  } else {
    throw new Error("expected an element");
  }
});

test("queryAll narrows its result with a type-guard predicate", async () => {
  const renderer = createRoot();
  await renderWithAct(
    renderer,
    <div>
      <span />
    </div>,
  );

  const containers: TestContainer[] = renderer.container.queryAll(
    (node): node is TestContainer => node.kind === "container",
    { includeSelf: true },
  );
  expect(containers).toEqual([renderer.container]);

  const elements: TestElement[] = renderer.container.queryAll((node) => node.kind === "element");
  expect(elements.map((node) => node.type)).toEqual(["div", "span"]);
});
