import { beforeEach, expect, jest, test } from "@jest/globals";
import {
  createContext,
  type ReactNode,
  type Ref,
  Suspense,
  use,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { createContainer } from "../create-container";
import { createPortal } from "../portal";
import type { Container } from "../reconciler";
import { mutationHostConfig } from "../reconciler/mutation";
import { createRoot } from "../renderer";
import type { TestContainer } from "../test-container";
import type { TestInstance } from "../test-instance";
import { resolveHostNode } from "../test-instance";
import { act, renderWithAct, unmountWithAct } from "../test-utils/render";
import type { JsonNode } from "../to-json";

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      list: { id?: string; children?: ReactNode; ref?: Ref<object | null> };
    }
  }
}

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

type Root = ReturnType<typeof createRoot>;

/** Runner-neutral rendering of `toJSON()` output; function props (refs) are left out. */
function markup(instance: TestInstance | TestContainer): string {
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

function findByType(root: Root, type: string): TestInstance[] {
  return root.container.queryAll((node) => node.type === type);
}

function findOne(root: Root, type: string): TestInstance {
  const [found] = findByType(root, type);
  return found;
}

function childIds(instance: TestInstance | TestContainer): string[] {
  return instance.children.map((child) =>
    typeof child === "string" ? child : String(child.props.id ?? child.type),
  );
}

test("acceptance example: rows follow their cells and keep their state", async () => {
  const root = createRoot();
  function Row({ text }: { text: string }) {
    const [n] = useState(0);
    return <span>{`${text} ${String(n)}`}</span>;
  }
  function List({ cells }: { cells: TestContainer[] }) {
    const items = ["a", "b"];
    return (
      <>
        <list />
        {items.map((text, i) => createPortal(<Row text={text} />, cells[i], text))}
      </>
    );
  }

  const cells = [createContainer("cell"), createContainer("cell")];
  await act(() => {
    root.render(<List cells={cells} />);
  });
  const list = root.container.queryAll((n) => n.type === "list")[0];
  cells.forEach((cell) => {
    cell.attach(list);
  });
  expect(root.container.toJSON()).toMatchInlineSnapshot(`
    <>
      <list>
        <span>
          a 0
        </span>
        <span>
          b 0
        </span>
      </list>
    </>
  `);

  const [spanA, spanB] = findByType(root, "span");
  // Move "b" before "a": rows follow their cells and keep their state.
  cells[1].attach(list, 0);
  expect(cells.map((cell) => cell.children[0])).toEqual([spanA, spanB]);
  expect(list.children).toEqual([spanB, spanA]);
  expect(markup(list)).toBe("<list><span>b 0</span><span>a 0</span></list>");
});

test("createContainer copies its props instead of sharing the caller's object", () => {
  const props = { id: 1 };
  const cell = createContainer("cell", props);
  props.id = 2;
  expect(cell.props).toEqual({ id: 1 });
});

test("a portal into an attached container is part of the root's tree; the container is not", async () => {
  const root = createRoot();
  const cell = createContainer("cell", { id: "c1", children: "ignored" });
  await renderWithAct(
    root,
    <>
      <list />
      {createPortal(<li id="row">Row</li>, cell)}
    </>,
  );

  // Detached: not reachable from the root, but its content is already there.
  expect(findByType(root, "li")).toEqual([]);
  expect(cell.parent).toBeNull();
  expect(markup(cell)).toBe('<cell id="c1"><li id="row">Row</li></cell>');

  const list = findOne(root, "list");
  cell.attach(list);

  const row = findOne(root, "li");
  // Transparent: the row sits where the cell is attached, and the cell itself isn't in the tree.
  expect(findByType(root, "cell")).toEqual([]);
  expect(list.children).toEqual([row]);
  expect(row.parent).toBe(list);
  expect(list.parent).toBe(root.container);
  // The handle still shows the cell's own side.
  expect(cell.parent).toBe(list);
  expect(cell.children).toEqual([row]);
  expect(cell.type).toBe("cell");
  expect(cell.props).toEqual({ id: "c1", children: "ignored" });
  expect(markup(root.container)).toBe('<><list><li id="row">Row</li></list></>');
  expect(cell.toJSON()).toEqual({
    type: "cell",
    props: { id: "c1" },
    children: [
      { type: "li", props: { id: "row" }, children: ["Row"], $$typeof: expect.anything() },
    ],
    $$typeof: Symbol.for("react.test.json"),
  });
});

test("a parent lists its React children, then its containers' content, then portal children", async () => {
  const root = createRoot();
  const [c1, c2, c3] = ["c1", "c2", "c3"].map((id) => createContainer("cell", { id }));

  function App({ own, portaled }: { own: string[]; portaled: string[] }) {
    const [host, setHost] = useState<TestInstance | null>(null);
    return (
      <>
        <section
          ref={(node: unknown) => {
            setHost(node as TestInstance | null);
          }}
        >
          {own.map((id) => (
            <header key={id} id={id} />
          ))}
        </section>
        <aside />
        {[c1, c2, c3].map((cell) => {
          const id = String(cell.props.id);
          return createPortal(<b id={id} />, cell, id);
        })}
        {host != null &&
          createPortal(
            portaled.map((id) => <li key={id} id={id} />),
            host,
          )}
      </>
    );
  }

  await renderWithAct(root, <App own={["h1"]} portaled={["p1"]} />);
  const host = findOne(root, "section");
  const aside = findOne(root, "aside");
  c1.attach(host);
  c2.attach(host);
  expect(childIds(host)).toEqual(["h1", "c1", "c2", "p1"]);

  c3.attach(host, 1);
  expect(childIds(host)).toEqual(["h1", "c1", "c3", "c2", "p1"]);
  c3.attach(host, 0);
  expect(childIds(host)).toEqual(["h1", "c3", "c1", "c2", "p1"]);
  // The index excludes the container being moved.
  c3.attach(host, 2);
  expect(childIds(host)).toEqual(["h1", "c1", "c2", "c3", "p1"]);

  // React updates to the parent's own and portal children don't move containers.
  await renderWithAct(root, <App own={["h2", "h1", "h3"]} portaled={["p2", "p1", "p3"]} />);
  expect(childIds(host)).toEqual(["h2", "h1", "h3", "c1", "c2", "c3", "p2", "p1", "p3"]);
  await renderWithAct(root, <App own={["h3"]} portaled={["p3"]} />);
  expect(childIds(host)).toEqual(["h3", "c1", "c2", "c3", "p3"]);
  await renderWithAct(root, <App own={[]} portaled={[]} />);
  expect(childIds(host)).toEqual(["c1", "c2", "c3"]);
  await renderWithAct(root, <App own={["h4"]} portaled={["p4"]} />);
  expect(childIds(host)).toEqual(["h4", "c1", "c2", "c3", "p4"]);

  // Moving to another parent, and to the root container.
  c2.attach(aside);
  expect(childIds(host)).toEqual(["h4", "c1", "c3", "p4"]);
  expect(childIds(aside)).toEqual(["c2"]);
  expect(c2.parent).toBe(aside);
  c1.attach(root.container, 0);
  expect(childIds(root.container)).toEqual(["section", "aside", "c1"]);
  expect(c1.parent).toBe(root.container);
});

test("containers attached to the root container survive the root's first render", async () => {
  const root = createRoot();
  const cell = createContainer("cell", { id: "c1" });
  cell.attach(root.container);

  await renderWithAct(
    root,
    <>
      <main />
      {createPortal(<b id="c1" />, cell)}
    </>,
  );
  expect(childIds(root.container)).toEqual(["main", "c1"]);

  mutationHostConfig.clearContainer(resolveHostNode(root.container) as Container);
  expect(childIds(root.container)).toEqual(["c1"]);
  expect(cell.parent).toBe(root.container);
});

test("a native list: cells in data order with one portal each", async () => {
  const root = createRoot();
  const cells = new Map<string, TestContainer>();
  const cellFor = (item: string) => {
    let cell = cells.get(item);
    if (cell === undefined) {
      cell = createContainer("cell", { id: item });
      cells.set(item, cell);
    }
    return cell;
  };

  let nextMountId = 0;
  const unmounted: string[] = [];
  function Row({ item }: { item: string }) {
    const [mountId] = useState(() => nextMountId++);
    useEffect(() => () => void unmounted.push(item), [item]);
    return <span>{`${item}#${String(mountId)}`}</span>;
  }

  function List({ items }: { items: string[] }) {
    return (
      <>
        <list />
        {items.map((item) => createPortal(<Row item={item} />, cellFor(item), item))}
      </>
    );
  }

  // Stands in for native code: attaches one cell per item in data order, detaches the others.
  async function renderList(items: string[]) {
    await renderWithAct(root, <List items={items} />);
    const list = findOne(root, "list");
    items.forEach((item, index) => {
      cellFor(item).attach(list, index);
    });
    for (const [item, cell] of cells) {
      if (!items.includes(item)) {
        cell.detach();
        cells.delete(item);
      }
    }
  }

  const rows = () => findByType(root, "span").map((span) => span.children[0]);

  await renderList(["a", "b"]);
  expect(rows()).toEqual(["a#0", "b#1"]);

  await renderList(["z", "a", "b"]);
  expect(rows()).toEqual(["z#2", "a#0", "b#1"]);

  await renderList(["b", "z", "a"]);
  expect(rows()).toEqual(["b#1", "z#2", "a#0"]);
  expect(findOne(root, "list").children).toEqual(findByType(root, "span"));

  await renderList(["b", "a"]);
  expect(rows()).toEqual(["b#1", "a#0"]);
  expect(unmounted).toEqual(["z"]);
  expect(markup(root.container)).toBe("<><list><span>b#1</span><span>a#0</span></list></>");
});

test("detaching a container keeps its portal content mounted until it is re-attached", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  const unmount = jest.fn<() => void>();
  function Row() {
    useEffect(() => unmount, []);
    return <li />;
  }

  await renderWithAct(
    root,
    <>
      <list />
      {createPortal(<Row />, cell)}
    </>,
  );
  const list = findOne(root, "list");
  cell.attach(list);
  const row = findOne(root, "li");

  cell.detach();
  expect(findByType(root, "li")).toEqual([]);
  expect(markup(root.container)).toBe("<><list></list></>");
  expect(list.children).toEqual([]);
  expect(cell.parent).toBeNull();
  // Content at the top of a detached container has no parent: it's not on screen.
  expect(row.parent).toBeNull();
  expect(unmount).not.toHaveBeenCalled();

  // Detaching again does nothing.
  cell.detach();
  expect(cell.parent).toBeNull();

  cell.attach(list);
  expect(findOne(root, "li")).toBe(row);
  expect(row.parent).toBe(list);
  expect(markup(root.container)).toBe("<><list><li></li></list></>");
});

test("containers stay attached to a parent React removed, attach rejects it, and root.unmount() detaches them", async () => {
  const root = createRoot();
  const cell = createContainer("cell");

  function App({ showList }: { showList: boolean }) {
    return (
      <>
        {showList && <list />}
        {createPortal(<li />, cell)}
      </>
    );
  }

  await renderWithAct(root, <App showList />);
  const list = findOne(root, "list");
  cell.attach(list);
  const row = findOne(root, "li");

  await renderWithAct(root, <App showList={false} />);
  expect(markup(root.container)).toBe("<></>");
  expect(list.parent).toBeNull();
  expect(cell.parent).toBe(list);
  expect(list.children).toEqual([row]);
  expect(row.parent).toBe(list);

  const other = createContainer("other");
  expect(() => {
    other.attach(list);
  }).toThrow("attach(...): parent is an element React has removed.");
  expect(() => {
    cell.attach(list, 0);
  }).toThrow("parent is an element React has removed.");
  expect(other.parent).toBeNull();
  expect(list.children).toEqual([row]);
  other.attach(root.container);
  expect(other.parent).toBe(root.container);

  const container = root.container;
  await unmountWithAct(root);
  expect(container.children).toEqual([]);
  expect(cell.parent).toBeNull();
  expect(other.parent).toBeNull();
  expect(list.children).toEqual([]);
  expect(cell.children).toEqual([]);
  expect(row.parent).toBeNull();
});

test("Suspense hiding an ancestor leaves its containers out, or keeps their props", async () => {
  const promise = new Promise<string>(() => {});
  function Suspending() {
    use(promise);
    return null;
  }

  async function renderSuspended(root: Root) {
    const cell = createContainer("cell", { id: "c1" });
    function App({ suspend }: { suspend: boolean }) {
      return (
        <Suspense fallback={<progress />}>
          <list id="list" />
          {createPortal(<span id="row" />, cell)}
          {suspend && <Suspending />}
        </Suspense>
      );
    }

    await renderWithAct(root, <App suspend={false} />);
    cell.attach(findOne(root, "list"));
    await renderWithAct(root, <App suspend />);
    return cell;
  }

  const root = createRoot();
  const cell = await renderSuspended(root);
  expect(markup(root.container)).toBe("<><progress></progress></>");
  expect(findByType(root, "cell")).toEqual([]);
  expect(findByType(root, "span")).toEqual([]);
  expect(cell.toJSON()).toEqual(expect.objectContaining({ type: "cell", children: [] }));

  const transformRoot = createRoot({
    transformHiddenInstanceProps: ({ props }) => ({ ...props, hidden: true }),
  });
  await renderSuspended(transformRoot);
  expect(transformRoot.container.toJSON()).toMatchInlineSnapshot(`
    <>
      <list
        hidden={true}
        id="list"
      >
        <span
          hidden={true}
          id="row"
        />
      </list>
      <progress />
    </>
  `);
});

test("createRefValue is never called for containers", () => {
  const createRefValue = jest.fn(() => ({ native: "view" }));
  const root = createRoot({ createRefValue });
  createContainer("cell");
  expect(root.container.refValue).toBeNull();
  expect(createRefValue).not.toHaveBeenCalled();
});

test("createPortal accepts a TestContainer, and attach accepts a TestInstance or an element's ref value", async () => {
  class FakeNativeView {
    readonly isNativeView = true;
  }
  const root = createRoot({ createRefValue: () => new FakeNativeView() });
  const first = createContainer("cell", { id: "first" });
  const second = createContainer("cell", { id: "second" });

  await renderWithAct(
    root,
    <>
      <list />
      {createPortal(<li id="a" />, first)}
      {createPortal(<li id="b" />, second)}
    </>,
  );
  const list = findOne(root, "list");

  first.attach(list.refValue!);
  second.attach(root.container);

  expect(markup(root.container)).toBe('<><list><li id="a"></li></list><li id="b"></li></>');
  expect(markup(second)).toBe('<cell id="second"><li id="b"></li></cell>');
});

test("the root container is a TestInstance; native containers are only handles", async () => {
  const root = createRoot();
  await renderWithAct(root, <list />);
  const cell = createContainer("cell");
  cell.attach(root.container);

  // The root container is the same TestInstance as without native containers.
  expect(root.container.type).toBe("");
  expect(root.container.props).toEqual({});
  expect(root.container.parent).toBeNull();
  expect(root.container.unstable_fiber).toBeNull();
  expect(root.container.constructor.name).toBe("TestInstance");
  expect("attach" in root.container).toBe(false);

  // A handle is not a TestInstance, and never shows up in the tree.
  expect(cell.constructor.name).toBe("TestContainer");
  expect("unstable_fiber" in cell).toBe(false);
  expect(root.container.children).toEqual([findOne(root, "list")]);
  expect(root.container.queryAll(() => true)).toEqual([findOne(root, "list")]);
  expect(cell.parent).toBe(root.container);
});

test("attach rejects invalid parents and indexes", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  const other = createContainer("other");
  const third = createContainer("third");

  await renderWithAct(
    root,
    <>
      <list />
      {createPortal(<li id="c" />, cell)}
      {createPortal(<li id="o" />, other)}
    </>,
  );
  const list = findOne(root, "list");
  cell.attach(list);
  other.attach(list);
  const row = cell.children[0] as TestInstance;

  expect(() => {
    cell.attach({});
  }).toThrow(
    "attach(...): parent must be a TestInstance (an element or root.container) or a ref value of an element, but received an object ([object Object]).",
  );
  expect(() => {
    cell.attach(null as unknown as object);
  }).toThrow("but received null.");
  expect(() => {
    cell.attach("list" as unknown as object);
  }).toThrow("but received a string.");

  const otherRoot = createRoot();
  await renderWithAct(otherRoot, <list />);
  expect(() => {
    cell.attach(findOne(otherRoot, "list"));
  }).toThrow("attach(...): parent belongs to a different root.");
  expect(() => {
    cell.attach(otherRoot.container);
  }).toThrow("parent belongs to a different root.");

  // Containers don't nest.
  const nesting =
    "attach(...): a container cannot be attached to another container. Attach it to an element or root.container.";
  expect(() => {
    cell.attach(cell);
  }).toThrow(nesting);
  expect(() => {
    cell.attach(other);
  }).toThrow(nesting);

  // An element rendered into the container itself.
  expect(() => {
    cell.attach(row);
  }).toThrow("attach(...): a container cannot be attached to itself or to one of its descendants.");

  // `list` has two containers; excluding `cell`, the index goes from 0 to 1.
  for (const index of [-1, 2, 1.5, Number.NaN]) {
    expect(() => {
      cell.attach(list, index);
    }).toThrow(
      `attach(...): index must be an integer between 0 and 1, but received ${String(index)}.`,
    );
  }
  expect(() => {
    third.attach(list, 3);
  }).toThrow("between 0 and 2");

  // Nothing moved.
  expect(childIds(list)).toEqual(["c", "o"]);
  expect(third.parent).toBeNull();

  cell.attach(list, 1);
  expect(childIds(list)).toEqual(["o", "c"]);
});

test("attach and createPortal throw after the container's root unmounts; detach does nothing", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  await renderWithAct(root, <list />);
  const list = findOne(root, "list");
  cell.attach(list);

  await unmountWithAct(root);
  expect(() => {
    cell.attach(list);
  }).toThrow("attach(...): the container's root has been unmounted.");
  expect(cell.parent).toBeNull();
  expect(() => {
    cell.detach();
  }).not.toThrow();
  expect(() => createPortal(<li />, cell)).toThrow(
    "createPortal(...): the target belongs to a root that has been unmounted.",
  );
});

test("an effect cleanup can detach its cell during root.unmount()", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  const cleanups: string[] = [];
  function List() {
    useEffect(() => {
      cell.attach(findOne(root, "list"));
      return () => {
        cell.detach();
        cleanups.push("detached");
      };
    }, []);
    return (
      <>
        <list />
        {createPortal(<li />, cell)}
      </>
    );
  }

  await renderWithAct(root, <List />);
  expect(cell.parent).not.toBeNull();
  await unmountWithAct(root);
  expect(cleanups).toEqual(["detached"]);
  expect(cell.parent).toBeNull();
});

test("a portal into another root's container is rejected", async () => {
  const otherRoot = createRoot();
  const cell = createContainer("cell");
  cell.attach(otherRoot.container);

  const root = createRoot({ onUncaughtError: jest.fn() });
  await expect(renderWithAct(root, <>{createPortal(<li />, cell)}</>)).rejects.toThrow(
    "createPortal(...): the target belongs to a different root.",
  );
  expect(cell.children).toEqual([]);
});

test("a function ref value of an element works as a createPortal target and an attach parent", async () => {
  function nativeList() {}
  const root = createRoot({
    createRefValue: (instance) => (instance.type === "list" ? nativeList : undefined),
  });
  const cell = createContainer("cell");
  function App({ withRow }: { withRow: boolean }) {
    return (
      <>
        <list />
        {createPortal(<li id="a" />, cell)}
        {withRow && createPortal(<li id="b" />, nativeList)}
      </>
    );
  }

  await renderWithAct(root, <App withRow={false} />);
  expect(findOne(root, "list").refValue).toBe(nativeList);
  cell.attach(nativeList);
  await renderWithAct(root, <App withRow />);

  expect(markup(root.container)).toBe('<><list><li id="a"></li><li id="b"></li></list></>');
});

test("a context provider above a portal reaches a row rendered into a container", async () => {
  const Theme = createContext("default");
  function Row() {
    return <span>{useContext(Theme)}</span>;
  }

  const root = createRoot();
  const cell = createContainer("cell");
  await renderWithAct(
    root,
    <>
      <list />
      <Theme.Provider value="dark">{createPortal(<Row />, cell)}</Theme.Provider>
    </>,
  );
  cell.attach(findOne(root, "list"));

  expect(markup(root.container)).toBe("<><list><span>dark</span></list></>");
});

test("several portals into one container appear in mount order", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  function App({ portals }: { portals: string[] }) {
    return (
      <>
        <list />
        {portals.map((id) => createPortal(<li id={id} />, cell, id))}
      </>
    );
  }

  await renderWithAct(root, <App portals={["b"]} />);
  cell.attach(findOne(root, "list"));
  await renderWithAct(root, <App portals={["a", "b"]} />);
  await renderWithAct(root, <App portals={["a", "b", "c"]} />);

  expect(childIds(cell)).toEqual(["b", "a", "c"]);
});

test("attached containers are transparent; detached content is off screen", async () => {
  const root = createRoot();
  const cell = createContainer("cell", { id: "cell" });
  const empty = createContainer("cell", { id: "empty" });

  await renderWithAct(
    root,
    <>
      <list id="list" />
      <aside id="aside" />
      {createPortal(
        <li id="row">
          <b id="inner" />
        </li>,
        cell,
      )}
    </>,
  );
  const list = findOne(root, "list");
  const aside = findOne(root, "aside");
  cell.attach(list);
  empty.attach(aside);

  // The cell's content sits under the element the cell is attached to.
  const row = findOne(root, "li");
  expect(list.children).toEqual([row]);
  expect(row.parent).toBe(list);
  // An element whose attached containers are all empty has no children.
  expect(aside.children).toEqual([]);
  expect(markup(root.container)).toBe(
    '<><list id="list"><li id="row"><b id="inner"></b></li></list><aside id="aside"></aside></>',
  );

  // The handle shows the cell's own side.
  expect(cell.parent).toBe(list);
  expect(cell.children).toEqual([row]);
  expect(markup(cell)).toBe('<cell id="cell"><li id="row"><b id="inner"></b></li></cell>');
  // The container itself never matches its own queries.
  expect(cell.queryAll(() => true, { includeSelf: true })).toEqual([row, findOne(root, "b")]);

  // Detached: the content leaves the root's tree, and its top has no parent, so walking up from
  // any of it never reaches root.container.
  const inner = findOne(root, "b");
  cell.detach();
  expect(list.children).toEqual([]);
  expect(findByType(root, "li")).toEqual([]);
  expect(row.parent).toBeNull();
  expect(inner.parent).toBe(row);
  expect(cell.queryAll((node) => node.type === "li")).toEqual([row]);
});

test("a container needs no root: it joins one on first attach or first portal render", async () => {
  class FakeNativeView {
    readonly isNativeView = true;
  }
  const root = createRoot({ createRefValue: () => new FakeNativeView() });
  const viaPortal = createContainer("cell", { id: "via-portal" });
  const viaAttach = createContainer("cell", { id: "via-attach" });

  // Before it joins a root, a container is empty and detached.
  expect(viaPortal.parent).toBeNull();
  expect(viaPortal.children).toEqual([]);
  expect(markup(viaPortal)).toBe('<cell id="via-portal"></cell>');
  expect(viaPortal.queryAll(() => true)).toEqual([]);

  await renderWithAct(
    root,
    <>
      <list />
      {createPortal(<li id="a" />, viaPortal)}
    </>,
  );
  // The portal render made `viaPortal` join `root`: its content uses the root's config.
  const [row] = viaPortal.children as TestInstance[];
  expect(row.refValue).toBeInstanceOf(FakeNativeView);

  // `viaAttach` joins `root` when it's attached to one of the root's elements.
  viaAttach.attach(findOne(root, "list"));
  viaPortal.attach(findOne(root, "list"), 0);
  expect(viaAttach.parent).toBe(findOne(root, "list"));
  expect(markup(root.container)).toBe('<><list><li id="a"></li></list></>');

  // Once joined, a container keeps its root.
  const otherRoot = createRoot({ onUncaughtError: jest.fn() });
  await renderWithAct(otherRoot, <list />);
  expect(() => {
    viaAttach.attach(findOne(otherRoot, "list"));
  }).toThrow("attach(...): parent belongs to a different root.");
  await expect(renderWithAct(otherRoot, <>{createPortal(<li />, viaAttach)}</>)).rejects.toThrow(
    "createPortal(...): the target belongs to a different root.",
  );

  // Unmounting the root detaches every container that joined it.
  await unmountWithAct(root);
  expect(viaPortal.parent).toBeNull();
  expect(viaAttach.parent).toBeNull();
});

test("a mock creates and attaches its cells without access to the root", async () => {
  // Stands in for a Jest mock of a native list: no root in scope, only createContainer.
  function MockNativeList({ items }: { items: string[] }) {
    const [cells] = useState(() => new Map<string, TestContainer>());
    const listRef = useRef<object | null>(null);
    const cellFor = (item: string) => {
      let cell = cells.get(item);
      if (cell === undefined) {
        cell = createContainer("cell", { id: item });
        cells.set(item, cell);
      }
      return cell;
    };

    useLayoutEffect(() => {
      items.forEach((item, index) => {
        cellFor(item).attach(listRef.current!, index);
      });
    });

    return (
      <>
        <list
          ref={(node) => {
            listRef.current = node;
          }}
        />
        {items.map((item) => createPortal(<span>{item}</span>, cellFor(item), item))}
      </>
    );
  }

  const root = createRoot();
  await renderWithAct(root, <MockNativeList items={["a", "b"]} />);
  expect(markup(root.container)).toBe("<><list><span>a</span><span>b</span></list></>");

  await renderWithAct(root, <MockNativeList items={["b", "a"]} />);
  expect(markup(root.container)).toBe("<><list><span>b</span><span>a</span></list></>");
});

test("attaching a new container to an element of an unmounted root throws", async () => {
  const root = createRoot();
  await renderWithAct(root, <list />);
  const list = findOne(root, "list");
  await unmountWithAct(root);

  expect(() => {
    createContainer("cell").attach(list);
  }).toThrow("attach(...): the parent's root has been unmounted.");
});
