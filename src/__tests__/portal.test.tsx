import { beforeEach, expect, jest, test } from "@jest/globals";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  Suspense,
  use,
  useContext,
  useLayoutEffect,
  useState,
} from "react";

import { attachContainer, createContainer } from "../container";
import { createPortal } from "../portal";
import { createRoot } from "../renderer";
import type { TestInstance } from "../test-instance";
import { getErrorClass } from "../test-utils/errors";
import { act, renderWithAct, unmountWithAct } from "../test-utils/render";
import type { JsonNode } from "../to-json";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

type PortalHostProps = {
  cell: TestInstance;
  own?: ReactNode;
  portal?: ReactNode;
};

/** Renders a `<section>` element and portals `portal` into the native container `cell`. */
function PortalHost({ cell, own, portal }: PortalHostProps) {
  return (
    <>
      <section>{own}</section>
      {portal != null ? createPortal(portal, cell) : null}
    </>
  );
}

/** Runner-neutral rendering of `toJSON()` output; function props (refs) are left out. */
function markup(instance: TestInstance): string {
  const json = instance.toJSON();
  return json == null ? "" : jsonToMarkup(json);
}

function jsonToMarkup(node: JsonNode): string {
  if (typeof node === "string") {
    return node;
  }

  const props = Object.entries(node.props)
    .filter(([, value]) => typeof value !== "function")
    .map(
      ([key, value]) =>
        ` ${key}=${typeof value === "string" ? JSON.stringify(value) : String(value)}`,
    )
    .join("");
  return `<${node.type}${props}>${node.children.map(jsonToMarkup).join("")}</${node.type}>`;
}

function findByType(root: ReturnType<typeof createRoot>, type: string): TestInstance[] {
  return root.container.queryAll((node) => node.type === type);
}

function childIds(instance: TestInstance): string[] {
  return instance.children.map((child) =>
    typeof child === "string" ? child : String(child.props.id),
  );
}

function getHost(root: ReturnType<typeof createRoot>): TestInstance {
  const [host] = findByType(root, "section");
  return host;
}

/** Renders `ui`, then attaches `cell` to the `<section>` it rendered. */
async function renderAndAttach(
  root: ReturnType<typeof createRoot>,
  ui: ReactElement,
  cell: TestInstance,
): Promise<void> {
  await renderWithAct(root, ui);
  attachContainer(cell, getHost(root));
}

test("changes inside a portal are reflected in the container", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  const renderRows = (ids: string[]) =>
    renderWithAct(
      root,
      <PortalHost
        cell={cell}
        portal={ids.map((id) => (
          <li key={id} id={id} />
        ))}
      />,
    );

  await renderRows(["a", "b"]);
  expect(childIds(cell)).toEqual(["a", "b"]);

  await renderRows(["b", "a"]);
  expect(childIds(cell)).toEqual(["b", "a"]);

  await renderRows(["c", "b", "d", "a"]);
  expect(childIds(cell)).toEqual(["c", "b", "d", "a"]);

  await renderRows(["c", "a"]);
  expect(childIds(cell)).toEqual(["c", "a"]);
});

test("several portals into one container appear in mount order", async () => {
  const root = createRoot();
  const cell = createContainer("cell");

  function App({ firstRows, showSecond }: { firstRows: string[]; showSecond: boolean }) {
    return (
      <>
        {createPortal(
          firstRows.map((id) => <li key={id} id={id} />),
          cell,
        )}
        {showSecond && createPortal(<hr id="second" />, cell)}
      </>
    );
  }

  await renderWithAct(root, <App firstRows={["a"]} showSecond={false} />);
  await renderWithAct(root, <App firstRows={["a"]} showSecond />);
  expect(childIds(cell)).toEqual(["a", "second"]);

  // Inserting before an existing row keeps the row inside its portal's range.
  await renderWithAct(root, <App firstRows={["b", "a"]} showSecond />);
  expect(childIds(cell)).toEqual(["b", "a", "second"]);

  // Portal children are not grouped per portal: a row appended to the first portal goes to the
  // end of the container, as in React DOM.
  await renderWithAct(root, <App firstRows={["b", "a", "c"]} showSecond />);
  expect(childIds(cell)).toEqual(["b", "a", "second", "c"]);

  await renderWithAct(root, <App firstRows={["b", "a", "c"]} showSecond={false} />);
  expect(childIds(cell)).toEqual(["b", "a", "c"]);
});

test("context, state, layout effects and ref callbacks work inside a portal", async () => {
  const Theme = createContext("default");
  const layoutEffect = jest.fn<(value: string) => void>();
  const refCallback = jest.fn<(node: unknown) => void>();
  let setCount: (value: number) => void = () => {};

  function Row() {
    const theme = useContext(Theme);
    const [count, setCountState] = useState(0);
    setCount = setCountState;
    useLayoutEffect(() => {
      layoutEffect(`${theme}:${String(count)}`);
    });
    return <li ref={refCallback} title={theme} value={count} />;
  }

  const root = createRoot();
  const cell = createContainer("cell");
  await renderAndAttach(
    root,
    <Theme value="dark">
      <PortalHost cell={cell} portal={<Row />} />
    </Theme>,
    cell,
  );

  const [row] = findByType(root, "li");
  expect(row.props).toMatchObject({ title: "dark", value: 0 });
  expect(layoutEffect).toHaveBeenLastCalledWith("dark:0");
  expect(refCallback).toHaveBeenLastCalledWith(row);

  await act(() => {
    setCount(1);
  });
  // Updates change the container's child in place.
  expect(findByType(root, "li")[0]).toBe(row);
  expect(row.props).toMatchObject({ title: "dark", value: 1 });
  expect(layoutEffect).toHaveBeenLastCalledWith("dark:1");
});

test("changing a portal's key remounts its content", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  function App({ portalKey }: { portalKey: string }) {
    return <>{createPortal(<li />, cell, portalKey)}</>;
  }

  await renderWithAct(root, <App portalKey="a" />);
  const [first] = cell.children as TestInstance[];

  await renderWithAct(root, <App portalKey="a" />);
  expect(cell.children).toEqual([first]);

  await renderWithAct(root, <App portalKey="b" />);
  const [second] = cell.children as TestInstance[];
  expect(second).not.toBe(first);
  expect(first.parent).toBeNull();
  expect(cell.children).toEqual([second]);
});

test("elements inside a portal use the target root's config", async () => {
  class FakeNativeView {
    constructor(readonly type: string) {}
  }
  const createRefValue = jest.fn((instance: TestInstance) => new FakeNativeView(instance.type));
  const refCallback = jest.fn<(node: unknown) => void>();

  const root = createRoot({ createRefValue, textComponentTypes: ["span"] });
  const cell = createContainer("cell");
  await renderAndAttach(
    root,
    <PortalHost
      cell={cell}
      portal={
        <li ref={refCallback}>
          <span>Hello</span>
        </li>
      }
    />,
    cell,
  );

  const [row] = findByType(root, "li");
  expect(refCallback).toHaveBeenLastCalledWith(expect.any(FakeNativeView));
  expect(row.refValue).toBe(refCallback.mock.lastCall?.[0]);
  expect(createRefValue).toHaveBeenCalledWith(row);

  // Raw text directly inside a portal follows the same rule as raw text at the root.
  await expect(
    renderWithAct(root, <PortalHost cell={cell} portal={<>Loose text</>} />),
  ).rejects.toThrow(
    'Invariant Violation: Text strings must be rendered within a <span> component. Detected attempt to render "Loose text" string within a <ROOT> component.',
  );
  await expect(
    renderWithAct(root, <PortalHost cell={cell} portal={<li>Text in row</li>} />),
  ).rejects.toThrow('Detected attempt to render "Text in row" string within a <li> component.');
});

test("a portal under a suspended boundary is hidden like in React DOM", async () => {
  let resolve: (value: string) => void = () => {};
  const promise = new Promise<string>((res) => {
    resolve = res;
  });
  function Suspending() {
    use(promise);
    return null;
  }

  const root = createRoot();
  const cell = createContainer("cell");
  function App({ suspend }: { suspend: boolean }) {
    return (
      <Suspense fallback={<progress />}>
        <PortalHost cell={cell} own={<header />} portal={<li id="a" />} />
        {suspend && <Suspending />}
      </Suspense>
    );
  }

  await renderAndAttach(root, <App suspend={false} />, cell);
  const [row] = findByType(root, "li");

  await renderWithAct(root, <App suspend />);
  // The portal content is hidden, not removed.
  expect(markup(root.container)).toBe("<><progress></progress></>");
  expect(cell.children).toEqual([]);
  expect(row.parent).toBe(cell);
  expect(row.toJSON()).toBeNull();

  await act(() => {
    resolve("done");
  });
  expect(markup(root.container)).toBe(
    '<><section><header></header><cell><li id="a"></li></cell></section></>',
  );
});

test("unmounting a portal and then the root leaves no portal children or parent links", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  const top = createContainer("top");
  attachContainer(top, root.container);

  function App({ rows, withTop = false }: { rows: string[]; withTop?: boolean }) {
    return (
      <>
        <PortalHost
          cell={cell}
          own={<header />}
          portal={rows.map((id) => (
            <li key={id} id={id} />
          ))}
        />
        {withTop && createPortal(<li id="top" />, top)}
      </>
    );
  }

  await renderAndAttach(root, <App rows={["a", "b"]} />, cell);
  const rows = findByType(root, "li");
  expect(rows).toHaveLength(2);

  await renderWithAct(root, <App rows={[]} />);
  expect(cell.children).toEqual([]);
  expect(rows.map((row) => row.parent)).toEqual([null, null]);

  await renderWithAct(root, <App rows={["c"]} withTop />);
  const container = root.container;
  const [nested, topRow] = findByType(root, "li");
  expect(nested.props.id).toBe("c");
  expect(topRow.props.id).toBe("top");

  await unmountWithAct(root);
  expect(container.children).toEqual([]);
  expect(cell.children).toEqual([]);
  expect(top.children).toEqual([]);
  expect(nested.parent).toBeNull();
  expect(topRow.parent).toBeNull();
});

test("createPortal rejects targets that are not native containers", async () => {
  expect(() => createPortal(<li />, {} as TestInstance)).toThrow(
    "createPortal(...): target must be a native container from createContainer, but received an object ([object Object]).",
  );
  expect(() => createPortal(<li />, null as unknown as TestInstance)).toThrow("but received null.");
  expect(() => createPortal(<li />, "section" as unknown as TestInstance)).toThrow(
    "but received a string.",
  );

  class FakeNativeView {
    readonly isNativeView = true;
  }
  const root = createRoot({
    createRefValue: (instance) => (instance.type === "ul" ? new FakeNativeView() : undefined),
  });
  await renderWithAct(
    root,
    <section>
      <ul />
    </section>,
  );
  const host = getHost(root);
  const refValue = findByType(root, "ul")[0].refValue as TestInstance;
  const elementHint =
    "Attach a native container to the element with attachContainer and portal into the container.";
  expect(() => createPortal(<li />, host)).toThrow(
    `createPortal(...): target must be a native container from createContainer, but received an element (<section>). ${elementHint}`,
  );
  expect(() => createPortal(<li />, refValue)).toThrow(
    `but received an element (<ul>). ${elementHint}`,
  );
  expect(() => createPortal(<li />, root.container)).toThrow(
    "createPortal(...): target must be a native container from createContainer, but received root.container. Attach a native container to root.container with attachContainer and portal into the container.",
  );
  for (const target of [{}, null, "section", host, refValue, root.container]) {
    expect(getErrorClass(() => createPortal(<li />, target as TestInstance))).toBe(TypeError);
  }

  const unmountedRoot = createRoot();
  const unmountedCell = createContainer("cell");
  attachContainer(unmountedCell, unmountedRoot.container);
  await unmountWithAct(unmountedRoot);
  expect(() => createPortal(<li />, unmountedCell)).toThrow(
    "createPortal(...): the target belongs to a root that has been unmounted.",
  );
  expect(getErrorClass(() => createPortal(<li />, unmountedCell))).toBe(Error);
});

test("a portal can render into a container attached to an element inside another portal", async () => {
  const root = createRoot();
  const outer = createContainer("outer");
  const inner = createContainer("inner");
  attachContainer(outer, root.container);
  function Inner() {
    return (
      <>
        <ul />
        {createPortal(<li id="nested" />, inner)}
      </>
    );
  }

  await renderWithAct(root, <>{createPortal(<Inner />, outer)}</>);
  const [list] = findByType(root, "ul");
  attachContainer(inner, list);

  const [row] = findByType(root, "li");
  expect(list.parent).toBe(outer);
  expect(outer.parent).toBe(root.container);
  expect(row.parent).toBe(inner);
  expect(inner.parent).toBe(list);
});
