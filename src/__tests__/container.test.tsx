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

import { attachContainer, createContainer, detachContainer } from "../container";
import { createPortal } from "../portal";
import type { Container } from "../reconciler";
import { mutationHostConfig } from "../reconciler/mutation";
import { createRoot } from "../renderer";
import type { TestInstance } from "../test-instance";
import { resolveHostNode, TestInstance as TestInstanceClass } from "../test-instance";
import { getErrorClass, getRejectionClass } from "../test-utils/errors";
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

function findByType(root: Root, type: string): TestInstance[] {
  return root.container.queryAll((node) => node.type === type);
}

function findOne(root: Root, type: string): TestInstance {
  const [found] = findByType(root, type);
  return found;
}

function childIds(instance: TestInstance): string[] {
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
  function List({ cells }: { cells: TestInstance[] }) {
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
    attachContainer(cell, list);
  });
  expect(root.container.toJSON()).toMatchInlineSnapshot(`
    <>
      <list>
        <cell>
          <span>
            a 0
          </span>
        </cell>
        <cell>
          <span>
            b 0
          </span>
        </cell>
      </list>
    </>
  `);

  const [spanA, spanB] = findByType(root, "span");
  // Move "b" before "a": rows follow their cells and keep their state.
  attachContainer(cells[1], list, 0);
  expect(list.children.map((cell) => (cell as TestInstance).children[0])).toEqual([spanB, spanA]);
  expect(list.children).toEqual([cells[1], cells[0]]);
  expect(markup(list)).toBe(
    "<list><cell><span>b 0</span></cell><cell><span>a 0</span></cell></list>",
  );
});

test("createContainer copies its props instead of sharing the caller's object", () => {
  const props = { id: 1 };
  const cell = createContainer("cell", props);
  props.id = 2;
  expect(cell.props).toEqual({ id: 1 });
});

test("a portal into an attached container is part of the root's tree", async () => {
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
  attachContainer(cell, list);

  const row = findOne(root, "li");
  expect(findOne(root, "cell")).toBe(cell);
  expect(row.parent).toBe(cell);
  expect(cell.parent).toBe(list);
  expect(list.parent).toBe(root.container);
  expect(cell.children).toEqual([row]);
  expect(cell.type).toBe("cell");
  expect(cell.props).toEqual({ id: "c1", children: "ignored" });
  expect(cell).toBeInstanceOf(TestInstanceClass);
  expect(cell.unstable_fiber).toBeNull();
  expect(cell.refValue).toBeNull();
  expect(markup(root.container)).toBe(
    '<><list><cell id="c1"><li id="row">Row</li></cell></list></>',
  );
  expect(cell.toJSON()).toEqual({
    type: "cell",
    props: { id: "c1" },
    children: [
      { type: "li", props: { id: "row" }, children: ["Row"], $$typeof: expect.anything() },
    ],
    $$typeof: Symbol.for("react.test.json"),
  });
});

test("a parent lists its React children, then its containers, then portal children", async () => {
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
  attachContainer(c1, host);
  attachContainer(c2, host);
  expect(childIds(host)).toEqual(["h1", "c1", "c2", "p1"]);

  attachContainer(c3, host, 1);
  expect(childIds(host)).toEqual(["h1", "c1", "c3", "c2", "p1"]);
  attachContainer(c3, host, 0);
  expect(childIds(host)).toEqual(["h1", "c3", "c1", "c2", "p1"]);
  // The index excludes the container being moved.
  attachContainer(c3, host, 2);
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
  attachContainer(c2, aside);
  expect(childIds(host)).toEqual(["h4", "c1", "c3", "p4"]);
  expect(childIds(aside)).toEqual(["c2"]);
  expect(c2.parent).toBe(aside);
  attachContainer(c1, root.container, 0);
  expect(childIds(root.container)).toEqual(["section", "aside", "c1"]);
  expect(c1.parent).toBe(root.container);
});

test("containers attached to the root container survive the root's first render", async () => {
  const root = createRoot();
  const cell = createContainer("cell", { id: "c1" });
  attachContainer(cell, root.container);

  await renderWithAct(root, <main />);
  expect(childIds(root.container)).toEqual(["main", "c1"]);

  mutationHostConfig.clearContainer(resolveHostNode(root.container) as Container);
  expect(childIds(root.container)).toEqual(["c1"]);
  expect(cell.parent).toBe(root.container);
});

test("a native list: cells in data order with one portal each", async () => {
  const root = createRoot();
  const cells = new Map<string, TestInstance>();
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
      attachContainer(cellFor(item), list, index);
    });
    for (const [item, cell] of cells) {
      if (!items.includes(item)) {
        detachContainer(cell);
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
  expect(childIds(findOne(root, "list"))).toEqual(["b", "z", "a"]);

  await renderList(["b", "a"]);
  expect(rows()).toEqual(["b#1", "a#0"]);
  expect(unmounted).toEqual(["z"]);
  expect(markup(root.container)).toBe(
    '<><list><cell id="b"><span>b#1</span></cell><cell id="a"><span>a#0</span></cell></list></>',
  );
});

test("native list: queries, parent, toJSON, row updates, detach, re-attach and unmount", async () => {
  const root = createRoot();
  const cells = new Map(
    ["a", "b", "c"].map((item) => [item, createContainer("cell", { id: item })]),
  );
  const setters = new Map<string, (label: string) => void>();

  function Row({ item }: { item: string }) {
    const [label, setLabel] = useState(item);
    setters.set(item, setLabel);
    return <li id={item}>{label}</li>;
  }

  function List({ items }: { items: string[] }) {
    return (
      <>
        <list id="list" />
        {items.map((item) => createPortal(<Row item={item} />, cells.get(item)!, item))}
      </>
    );
  }

  await renderWithAct(root, <List items={["a", "b", "c"]} />);
  const list = findOne(root, "list");
  // Test code picks the order, like a native list laying out its cells.
  for (const item of ["c", "a", "b"]) {
    attachContainer(cells.get(item)!, list);
  }

  // Queries reach the rows through the cells, and `parent` walks back up.
  const rows = findByType(root, "li");
  expect(rows.map((row) => String(row.props.id))).toEqual(["c", "a", "b"]);
  for (const row of rows) {
    const cell = cells.get(String(row.props.id))!;
    expect(row.parent).toBe(cell);
    expect(cell.parent).toBe(list);
    expect(list.parent).toBe(root.container);
  }
  expect(markup(root.container)).toBe(
    '<><list id="list"><cell id="c"><li id="c">c</li></cell><cell id="a"><li id="a">a</li></cell><cell id="b"><li id="b">b</li></cell></list></>',
  );

  // A row update changes the row in place, inside its cell.
  const [, rowA] = rows;
  await act(() => {
    setters.get("a")!("A!");
  });
  expect(findByType(root, "li")[1]).toBe(rowA);
  expect(rowA.children).toEqual(["A!"]);
  expect(markup(cells.get("a")!)).toBe('<cell id="a"><li id="a">A!</li></cell>');

  // Detach and re-attach at another position: the row keeps its state.
  detachContainer(cells.get("a")!);
  expect(findByType(root, "li").map((row) => String(row.props.id))).toEqual(["c", "b"]);
  expect(cells.get("a")!.parent).toBeNull();
  attachContainer(cells.get("a")!, list, 0);
  expect(findByType(root, "li")).toEqual([rowA, rows[0], rows[2]]);
  expect(rowA.children).toEqual(["A!"]);

  // Unmounting the root detaches the cells and removes the rows.
  await unmountWithAct(root);
  for (const cell of cells.values()) {
    expect(cell.parent).toBeNull();
    expect(cell.children).toEqual([]);
  }
  expect(list.children).toEqual([]);
  expect(rows.map((row) => row.parent)).toEqual([null, null, null]);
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
  attachContainer(cell, list);
  const row = findOne(root, "li");

  detachContainer(cell);
  expect(findByType(root, "li")).toEqual([]);
  expect(markup(root.container)).toBe("<><list></list></>");
  expect(list.children).toEqual([]);
  expect(cell.parent).toBeNull();
  expect(row.parent).toBe(cell);
  expect(unmount).not.toHaveBeenCalled();

  // Detaching again does nothing.
  detachContainer(cell);
  expect(cell.parent).toBeNull();

  attachContainer(cell, list);
  expect(findOne(root, "li")).toBe(row);
  expect(markup(root.container)).toBe("<><list><cell><li></li></cell></list></>");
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
  attachContainer(cell, list);
  const row = findOne(root, "li");

  await renderWithAct(root, <App showList={false} />);
  expect(markup(root.container)).toBe("<></>");
  expect(list.parent).toBeNull();
  expect(cell.parent).toBe(list);
  expect(list.children).toEqual([cell]);
  expect(row.parent).toBe(cell);

  const other = createContainer("other");
  expect(() => {
    attachContainer(other, list);
  }).toThrow("attachContainer(...): parent is an element React has removed.");
  expect(() => {
    attachContainer(cell, list, 0);
  }).toThrow("parent is an element React has removed.");
  expect(
    getErrorClass(() => {
      attachContainer(other, list);
    }),
  ).toBe(Error);
  expect(
    getErrorClass(() => {
      attachContainer(cell, list, 0);
    }),
  ).toBe(Error);
  expect(other.parent).toBeNull();
  expect(list.children).toEqual([cell]);
  attachContainer(other, root.container);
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

test("attachContainer rejects an element React removes in the same commit, from a layout effect", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  const errors: unknown[] = [];
  let removed: TestInstance[] = [];

  function Sibling({ showList }: { showList: boolean }) {
    useLayoutEffect(() => {
      if (showList) {
        return;
      }

      // Same commit as the removal: React hasn't run passive effects yet.
      for (const parent of removed) {
        try {
          attachContainer(cell, parent);
        } catch (error) {
          errors.push(error);
        }
      }
    }, [showList]);
    return null;
  }

  function App({ showList }: { showList: boolean }) {
    return (
      <>
        {showList && (
          <list>
            <li />
          </list>
        )}
        <Sibling showList={showList} />
      </>
    );
  }

  await renderWithAct(root, <App showList />);
  removed = [findOne(root, "list"), findOne(root, "li")];

  await renderWithAct(root, <App showList={false} />);
  expect(errors).toHaveLength(2);
  for (const error of errors) {
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).constructor).toBe(Error);
    expect((error as Error).message).toBe(
      "attachContainer(...): parent is an element React has removed.",
    );
  }
  expect(cell.parent).toBeNull();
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
    attachContainer(cell, findOne(root, "list"));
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
        <cell
          id="c1"
        >
          <span
            hidden={true}
            id="row"
          />
        </cell>
      </list>
      <progress />
    </>
  `);
});

test("containers have a null refValue and skip createRefValue", () => {
  const createRefValue = jest.fn(() => ({ native: "view" }));
  const root = createRoot({ createRefValue });
  const cell = createContainer("cell");
  expect(cell.refValue).toBeNull();
  expect(root.container.refValue).toBeNull();
  expect(createRefValue).not.toHaveBeenCalled();
});

test("createPortal and attachContainer accept a TestInstance or an element's ref value", async () => {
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

  attachContainer(first, list.refValue!);
  attachContainer(second, root.container);

  expect(markup(root.container)).toBe(
    '<><list><cell id="first"><li id="a"></li></cell></list><cell id="second"><li id="b"></li></cell></>',
  );
});

test("native containers are TestInstances in the tree, like root.container", async () => {
  const root = createRoot();
  await renderWithAct(root, <list />);
  const list = findOne(root, "list");
  const cell = createContainer("cell", { id: "c1" });
  attachContainer(cell, list);

  // Same class as elements and root.container; a container has no fiber or ref value.
  expect(cell).toBeInstanceOf(TestInstanceClass);
  expect(cell.constructor.name).toBe("TestInstance");
  expect(cell.unstable_fiber).toBeNull();
  expect(cell.refValue).toBeNull();
  expect("attach" in cell).toBe(false);

  // Queries find it like any node.
  expect(findByType(root, "cell")).toEqual([cell]);
  expect(list.children).toEqual([cell]);
  expect(cell.parent).toBe(list);
});

test("attachContainer and detachContainer only accept native containers", async () => {
  const root = createRoot();
  await renderWithAct(root, <list />);
  const list = findOne(root, "list");

  expect(() => {
    attachContainer(root.container, list);
  }).toThrow(
    "attachContainer(...): container must be a native container from createContainer, but received root.container.",
  );
  expect(() => {
    detachContainer(list);
  }).toThrow(
    "detachContainer(...): container must be a native container from createContainer, but received an element (<list>).",
  );
  expect(() => {
    detachContainer({} as TestInstance);
  }).toThrow("but received an object ([object Object]).");
  expect(
    getErrorClass(() => {
      attachContainer(root.container, list);
    }),
  ).toBe(TypeError);
  expect(
    getErrorClass(() => {
      detachContainer(list);
    }),
  ).toBe(TypeError);
  expect(
    getErrorClass(() => {
      detachContainer({} as TestInstance);
    }),
  ).toBe(TypeError);
});

test("attachContainer rejects invalid parents and indexes", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  const other = createContainer("other");
  const third = createContainer("third");

  await renderWithAct(
    root,
    <>
      <list />
      {createPortal(<li />, cell)}
    </>,
  );
  const list = findOne(root, "list");
  attachContainer(cell, list);
  attachContainer(other, list);
  const row = cell.children[0] as TestInstance;

  expect(() => {
    attachContainer(cell, {});
  }).toThrow(
    "attachContainer(...): parent must be a TestInstance (an element or root.container) or a ref value of an element, but received an object ([object Object]).",
  );
  expect(() => {
    attachContainer(cell, null as unknown as object);
  }).toThrow("but received null.");
  expect(() => {
    attachContainer(cell, "list" as unknown as object);
  }).toThrow("but received a string.");
  for (const parent of [{}, null, "list"]) {
    expect(
      getErrorClass(() => {
        attachContainer(cell, parent as object);
      }),
    ).toBe(TypeError);
  }

  // Containers don't nest.
  const nesting =
    "attachContainer(...): a container cannot be attached to another container. Attach it to an element or root.container.";
  expect(() => {
    attachContainer(third, cell);
  }).toThrow(nesting);
  expect(() => {
    attachContainer(cell, cell);
  }).toThrow(nesting);
  expect(() => {
    attachContainer(cell, createContainer("cell"));
  }).toThrow(nesting);
  expect(
    getErrorClass(() => {
      attachContainer(third, cell);
    }),
  ).toBe(TypeError);
  expect(
    getErrorClass(() => {
      attachContainer(cell, cell);
    }),
  ).toBe(TypeError);

  const otherRoot = createRoot();
  await renderWithAct(otherRoot, <list />);
  expect(() => {
    attachContainer(cell, findOne(otherRoot, "list"));
  }).toThrow("attachContainer(...): parent belongs to a different root.");
  expect(() => {
    attachContainer(cell, otherRoot.container);
  }).toThrow("parent belongs to a different root.");
  expect(
    getErrorClass(() => {
      attachContainer(cell, findOne(otherRoot, "list"));
    }),
  ).toBe(Error);
  expect(
    getErrorClass(() => {
      attachContainer(cell, otherRoot.container);
    }),
  ).toBe(Error);

  expect(() => {
    attachContainer(cell, row);
  }).toThrow(
    "attachContainer(...): a container cannot be attached to itself or to one of its descendants.",
  );
  expect(
    getErrorClass(() => {
      attachContainer(cell, row);
    }),
  ).toBe(Error);

  // `list` has two containers; excluding `cell`, the index goes from 0 to 1.
  for (const index of [-1, 2, 1.5, Number.NaN]) {
    expect(() => {
      attachContainer(cell, list, index);
    }).toThrow(
      `attachContainer(...): index must be an integer between 0 and 1, but received ${String(index)}.`,
    );
  }
  expect(() => {
    attachContainer(third, list, 3);
  }).toThrow("between 0 and 2");
  for (const index of [-1, 2, 1.5, Number.NaN]) {
    expect(
      getErrorClass(() => {
        attachContainer(cell, list, index);
      }),
    ).toBe(RangeError);
  }
  expect(
    getErrorClass(() => {
      attachContainer(third, list, 3);
    }),
  ).toBe(RangeError);

  // Nothing moved.
  expect(list.children).toEqual([cell, other]);
  expect(third.parent).toBeNull();

  attachContainer(cell, list, 1);
  expect(list.children).toEqual([other, cell]);
});

test("attachContainer throws after the root unmounts; detachContainer does nothing", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  await renderWithAct(root, <list />);
  const list = findOne(root, "list");
  attachContainer(cell, list);

  await unmountWithAct(root);
  expect(() => {
    attachContainer(cell, list);
  }).toThrow("attachContainer(...): the container's root has been unmounted.");
  expect(
    getErrorClass(() => {
      attachContainer(cell, list);
    }),
  ).toBe(Error);
  expect(cell.parent).toBeNull();
  expect(() => {
    detachContainer(cell);
  }).not.toThrow();
  // A new container has no root yet, so it can still be created.
  expect(createContainer("cell").parent).toBeNull();
  expect(() => createPortal(<li />, cell)).toThrow(
    "createPortal(...): the target belongs to a root that has been unmounted.",
  );
  expect(getErrorClass(() => createPortal(<li />, cell))).toBe(Error);
});

test("an effect cleanup can detach its cell during root.unmount()", async () => {
  const root = createRoot();
  const cell = createContainer("cell");
  const cleanups: string[] = [];
  function List() {
    useEffect(() => {
      attachContainer(cell, findOne(root, "list"));
      return () => {
        detachContainer(cell);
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
  await renderWithAct(otherRoot, <list />);
  const cell = createContainer("cell");
  attachContainer(cell, otherRoot.container);

  const root = createRoot({ onUncaughtError: jest.fn() });
  await expect(renderWithAct(root, <>{createPortal(<li />, cell)}</>)).rejects.toThrow(
    "createPortal(...): the target belongs to a different root.",
  );
  expect(
    await getRejectionClass(renderWithAct(root, <>{createPortal(<li id="again" />, cell)}</>)),
  ).toBe(Error);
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
  attachContainer(cell, nativeList);
  await renderWithAct(root, <App withRow />);

  expect(markup(root.container)).toBe(
    '<><list><cell><li id="a"></li></cell><li id="b"></li></list></>',
  );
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
  attachContainer(cell, findOne(root, "list"));

  expect(markup(root.container)).toBe("<><list><cell><span>dark</span></cell></list></>");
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
  attachContainer(cell, findOne(root, "list"));
  await renderWithAct(root, <App portals={["a", "b"]} />);
  await renderWithAct(root, <App portals={["a", "b", "c"]} />);

  expect(childIds(cell)).toEqual(["b", "a", "c"]);
});

test("an attached container shows up in the tree; detached, it's the root of its own tree", async () => {
  const root = createRoot();
  const cell = createContainer("cell", { id: "cell" });

  await renderWithAct(
    root,
    <>
      <list id="list" />
      {createPortal(
        <li id="row">
          <b id="inner" />
        </li>,
        cell,
      )}
    </>,
  );
  const list = findOne(root, "list");
  attachContainer(cell, list);

  // The cell sits between the list and its content, like any element would.
  const row = findOne(root, "li");
  const inner = findOne(root, "b");
  expect(list.children).toEqual([cell]);
  expect(cell.children).toEqual([row]);
  expect(row.parent).toBe(cell);
  expect(cell.parent).toBe(list);
  expect(markup(root.container)).toBe(
    '<><list id="list"><cell id="cell"><li id="row"><b id="inner"></b></li></cell></list></>',
  );
  expect(cell.queryAll(() => true, { includeSelf: true })).toEqual([cell, row, inner]);

  // Detached: the cell and its content leave the root's tree. The cell's parent is null, so
  // walking up from its content never reaches root.container.
  detachContainer(cell);
  expect(list.children).toEqual([]);
  expect(findByType(root, "li")).toEqual([]);
  expect(cell.parent).toBeNull();
  expect(row.parent).toBe(cell);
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
  attachContainer(viaAttach, findOne(root, "list"));
  attachContainer(viaPortal, findOne(root, "list"), 0);
  expect(viaAttach.parent).toBe(findOne(root, "list"));
  expect(markup(root.container)).toBe(
    '<><list><cell id="via-portal"><li id="a"></li></cell><cell id="via-attach"></cell></list></>',
  );

  // Once joined, a container keeps its root.
  const otherRoot = createRoot({ onUncaughtError: jest.fn() });
  await renderWithAct(otherRoot, <list />);
  expect(() => {
    attachContainer(viaAttach, findOne(otherRoot, "list"));
  }).toThrow("attachContainer(...): parent belongs to a different root.");
  await expect(renderWithAct(otherRoot, <>{createPortal(<li />, viaAttach)}</>)).rejects.toThrow(
    "createPortal(...): the target belongs to a different root.",
  );

  // Unmounting the root detaches every container that joined it.
  await unmountWithAct(root);
  expect(viaPortal.parent).toBeNull();
  expect(viaAttach.parent).toBeNull();
});

test("a mock creates and attaches its cells without access to the root", async () => {
  // Stands in for a Jest mock of a native list: no root in scope, only the module functions.
  function MockNativeList({ items }: { items: string[] }) {
    const [cells] = useState(() => new Map<string, TestInstance>());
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
        attachContainer(cellFor(item), listRef.current!, index);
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
  expect(markup(root.container)).toBe(
    '<><list><cell id="a"><span>a</span></cell><cell id="b"><span>b</span></cell></list></>',
  );

  await renderWithAct(root, <MockNativeList items={["b", "a"]} />);
  expect(markup(root.container)).toBe(
    '<><list><cell id="b"><span>b</span></cell><cell id="a"><span>a</span></cell></list></>',
  );
});

test("attaching a new container to an element of an unmounted root throws", async () => {
  const root = createRoot();
  await renderWithAct(root, <list />);
  const list = findOne(root, "list");
  await unmountWithAct(root);

  expect(() => {
    attachContainer(createContainer("cell"), list);
  }).toThrow("attachContainer(...): the parent's root has been unmounted.");
  expect(
    getErrorClass(() => {
      attachContainer(createContainer("cell"), list);
    }),
  ).toBe(Error);
});
