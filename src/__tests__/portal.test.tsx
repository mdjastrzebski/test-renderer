import { beforeEach, expect, jest, test } from "@jest/globals";
import {
  createContext,
  type ReactNode,
  Suspense,
  use,
  useContext,
  useLayoutEffect,
  useState,
} from "react";
import type { Fiber } from "react-reconciler";

import { Tag } from "../constants";
import { createPortal } from "../portal";
import type { PortalContainer } from "../reconciler";
import { coreHostConfig } from "../reconciler/core";
import { mutationHostConfig } from "../reconciler/mutation";
import { createRootContainer } from "../reconciler/utils";
import { createRoot } from "../renderer";
import type { TestInstance } from "../test-instance";
import { getErrorClass, getRejectionClass } from "../test-utils/errors";
import { act, renderWithAct, unmountWithAct } from "../test-utils/render";
import type { JsonNode } from "../to-json";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

function captureRef(set: (value: TestInstance | null) => void) {
  return (node: unknown) => {
    set(node as TestInstance | null);
  };
}

type PortalHostProps = {
  own?: ReactNode;
  portal?: ReactNode;
};

/**
 * Renders a `<section>` element and portals `portal` into whatever its ref received (a
 * `TestInstance`, or a `createRefValue` value) once the ref has attached.
 */
function PortalHost({ own, portal }: PortalHostProps) {
  const [target, setTarget] = useState<object | null>(null);
  return (
    <>
      <section
        ref={(node: unknown) => {
          setTarget(node as object | null);
        }}
      >
        {own}
      </section>
      {target != null && portal != null ? createPortal(portal, target) : null}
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

test("portal into a host element is part of the root's tree", async () => {
  const root = createRoot();
  await renderWithAct(root, <PortalHost own={<header />} portal={<li id="a">Row A</li>} />);

  const host = getHost(root);
  expect(host.children.map((child) => (typeof child === "string" ? child : child.type))).toEqual([
    "header",
    "li",
  ]);
  expect(markup(root.container)).toBe(
    '<><section><header></header><li id="a">Row A</li></section></>',
  );

  const [row] = findByType(root, "li");
  expect(row.props.id).toBe("a");
  expect(row.parent).toBe(host);
  expect(row.parent?.parent).toBe(root.container);
  expect(row.unstable_fiber).not.toBeNull();
});

test("portal into root.container shows up after the root's own children", async () => {
  const root = createRoot();
  function App() {
    return (
      <>
        <h1 />
        {createPortal(<aside />, root.container)}
        <footer />
      </>
    );
  }

  await renderWithAct(root, <App />);

  expect(markup(root.container)).toBe("<><h1></h1><footer></footer><aside></aside></>");
  const [portaled] = findByType(root, "aside");
  expect(portaled.parent).toBe(root.container);
});

test("changes inside a portal are reflected in the target", async () => {
  const root = createRoot();
  const rows = (ids: string[]) => ids.map((id) => <li key={id} id={id} />);
  const ids = () => childIds(getHost(root));

  await renderWithAct(root, <PortalHost own={<header id="own" />} portal={rows(["a", "b"])} />);
  expect(ids()).toEqual(["own", "a", "b"]);

  await renderWithAct(root, <PortalHost own={<header id="own" />} portal={rows(["b", "a"])} />);
  expect(ids()).toEqual(["own", "b", "a"]);

  await renderWithAct(
    root,
    <PortalHost own={<header id="own" />} portal={rows(["c", "b", "d", "a"])} />,
  );
  expect(ids()).toEqual(["own", "c", "b", "d", "a"]);

  await renderWithAct(root, <PortalHost own={<header id="own" />} portal={rows(["c", "a"])} />);
  expect(ids()).toEqual(["own", "c", "a"]);

  // Own children added later still go before rows the portal inserted.
  await renderWithAct(
    root,
    <PortalHost
      own={[<header key="own" id="own" />, <footer key="own2" id="own2" />]}
      portal={rows(["c", "a"])}
    />,
  );
  expect(ids()).toEqual(["own", "own2", "c", "a"]);
});

test("several portals into one target appear in mount order", async () => {
  const root = createRoot();

  function App({ firstRows, showSecond }: { firstRows: string[]; showSecond: boolean }) {
    const [target, setTarget] = useState<TestInstance | null>(null);
    return (
      <>
        <section ref={captureRef(setTarget)} />
        {target != null &&
          createPortal(
            firstRows.map((id) => <li key={id} id={id} />),
            target,
          )}
        {target != null && showSecond && createPortal(<hr id="second" />, target)}
      </>
    );
  }

  const ids = () => childIds(getHost(root));

  await renderWithAct(root, <App firstRows={["a"]} showSecond={false} />);
  await renderWithAct(root, <App firstRows={["a"]} showSecond />);
  expect(ids()).toEqual(["a", "second"]);

  // Inserting before an existing row keeps the row inside its portal's range.
  await renderWithAct(root, <App firstRows={["b", "a"]} showSecond />);
  expect(ids()).toEqual(["b", "a", "second"]);

  // Portal children are not grouped per portal: a row appended to the first portal goes to the
  // end of the target, as in React DOM.
  await renderWithAct(root, <App firstRows={["b", "a", "c"]} showSecond />);
  expect(ids()).toEqual(["b", "a", "second", "c"]);

  await renderWithAct(root, <App firstRows={["b", "a", "c"]} showSecond={false} />);
  expect(ids()).toEqual(["b", "a", "c"]);
});

test("changing the target's own children keeps portal children intact", async () => {
  const root = createRoot();
  const portal = (
    <>
      <li id="p1" />
      <li id="p2" />
    </>
  );
  const own = (keys: string[]) => keys.map((key) => <header key={key} id={key} />);
  const ids = () => childIds(getHost(root));

  await renderWithAct(root, <PortalHost own={own(["a"])} portal={portal} />);
  expect(ids()).toEqual(["a", "p1", "p2"]);

  // Appended own child goes before portal children.
  await renderWithAct(root, <PortalHost own={own(["a", "b"])} portal={portal} />);
  expect(ids()).toEqual(["a", "b", "p1", "p2"]);

  // Reorder and insert own children.
  await renderWithAct(root, <PortalHost own={own(["c", "b", "a"])} portal={portal} />);
  expect(ids()).toEqual(["c", "b", "a", "p1", "p2"]);

  // Remove all own children, then add one back.
  await renderWithAct(root, <PortalHost own={null} portal={portal} />);
  expect(ids()).toEqual(["p1", "p2"]);
  await renderWithAct(root, <PortalHost own={own(["z"])} portal={portal} />);
  expect(ids()).toEqual(["z", "p1", "p2"]);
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
  await renderWithAct(
    root,
    <Theme value="dark">
      <PortalHost portal={<Row />} />
    </Theme>,
  );

  const [row] = findByType(root, "li");
  expect(row.props).toMatchObject({ title: "dark", value: 0 });
  expect(layoutEffect).toHaveBeenLastCalledWith("dark:0");
  expect(refCallback).toHaveBeenLastCalledWith(row);

  await act(() => {
    setCount(1);
  });
  // Updates change the target's child in place.
  expect(findByType(root, "li")[0]).toBe(row);
  expect(row.props).toMatchObject({ title: "dark", value: 1 });
  expect(layoutEffect).toHaveBeenLastCalledWith("dark:1");
});

test("changing a portal's key remounts its content", async () => {
  const root = createRoot();
  function App({ portalKey }: { portalKey: string }) {
    return <>{createPortal(<li />, root.container, portalKey)}</>;
  }

  await renderWithAct(root, <App portalKey="a" />);
  const [first] = findByType(root, "li");

  await renderWithAct(root, <App portalKey="a" />);
  expect(findByType(root, "li")[0]).toBe(first);

  await renderWithAct(root, <App portalKey="b" />);
  const [second] = findByType(root, "li");
  expect(second).not.toBe(first);
  expect(first.parent).toBeNull();
  expect(root.container.children).toEqual([second]);
});

test("elements inside a portal use the target root's config", async () => {
  class FakeNativeView {
    constructor(readonly type: string) {}
  }
  const createRefValue = jest.fn((instance: TestInstance) => new FakeNativeView(instance.type));
  const refCallback = jest.fn<(node: unknown) => void>();

  const root = createRoot({ createRefValue, textComponentTypes: ["span"] });
  await renderWithAct(
    root,
    <PortalHost
      portal={
        <li ref={refCallback}>
          <span>Hello</span>
        </li>
      }
    />,
  );

  const [row] = findByType(root, "li");
  expect(refCallback).toHaveBeenLastCalledWith(expect.any(FakeNativeView));
  expect(row.refValue).toBe(refCallback.mock.lastCall?.[0]);
  expect(createRefValue).toHaveBeenCalledWith(row);

  // Raw text directly inside a portal follows the same rule as raw text at the root.
  await expect(renderWithAct(root, <PortalHost portal={<>Loose text</>} />)).rejects.toThrow(
    'Invariant Violation: Text strings must be rendered within a <span> component. Detected attempt to render "Loose text" string within a <ROOT> component.',
  );
  await expect(renderWithAct(root, <PortalHost portal={<li>Text in row</li>} />)).rejects.toThrow(
    'Detected attempt to render "Text in row" string within a <li> component.',
  );
});

test("transformHiddenInstanceProps applies inside a portal hidden by Suspense", async () => {
  const promise = new Promise<string>(() => {});
  function Suspending() {
    use(promise);
    return null;
  }

  function App({ suspend }: { suspend: boolean }) {
    return (
      <Suspense fallback={<progress />}>
        {createPortal(<li id="a" />, root.container)}
        {suspend && <Suspending />}
      </Suspense>
    );
  }

  const root = createRoot({
    transformHiddenInstanceProps: ({ props }) => ({ ...props, hidden: true }),
  });
  await renderWithAct(root, <App suspend={false} />);
  await renderWithAct(root, <App suspend />);

  expect(markup(root.container)).toBe('<><progress></progress><li id="a" hidden=true></li></>');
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
  function App({ suspend }: { suspend: boolean }) {
    return (
      <Suspense fallback={<progress />}>
        <PortalHost own={<header />} portal={<li id="a" />} />
        {suspend && <Suspending />}
      </Suspense>
    );
  }

  await renderWithAct(root, <App suspend={false} />);
  const host = getHost(root);
  const [header] = findByType(root, "header");
  const [row] = findByType(root, "li");

  await renderWithAct(root, <App suspend />);
  // The host and the portal content are hidden, not removed.
  expect(markup(root.container)).toBe("<><progress></progress></>");
  expect(host.children).toEqual([header]);
  expect(row.parent).toBe(host);
  expect(row.toJSON()).toBeNull();

  await act(() => {
    resolve("done");
  });
  expect(markup(root.container)).toBe('<><section><header></header><li id="a"></li></section></>');
});

test("unmounting a portal and then the root leaves no portal children or parent links", async () => {
  const root = createRoot();
  await renderWithAct(
    root,
    <PortalHost
      own={<header />}
      portal={
        <>
          <li id="a" />
          <li id="b" />
        </>
      }
    />,
  );
  const host = getHost(root);
  const rows = findByType(root, "li");
  expect(rows).toHaveLength(2);

  await renderWithAct(root, <PortalHost own={<header />} />);
  expect(host.children.map((child) => (typeof child === "string" ? child : child.type))).toEqual([
    "header",
  ]);
  expect(rows.map((row) => row.parent)).toEqual([null, null]);

  function RootPortal() {
    return (
      <>
        <PortalHost portal={<li id="c" />} />
        {createPortal(<li id="top" />, root.container)}
      </>
    );
  }
  await renderWithAct(root, <RootPortal />);
  const container = root.container;
  const [nested, top] = findByType(root, "li");
  expect(nested.props.id).toBe("c");
  expect(top.props.id).toBe("top");

  await unmountWithAct(root);
  expect(container.children).toEqual([]);
  expect(nested.parent).toBeNull();
  expect(top.parent).toBeNull();
});

test("unmounting the target while the portal stays mounted does not throw", async () => {
  const root = createRoot();
  let target: TestInstance | null = null;

  function App({ showTarget }: { showTarget: boolean }) {
    const [captured, setCaptured] = useState<TestInstance | null>(null);
    return (
      <>
        {showTarget && (
          <section
            ref={(node: unknown) => {
              if (node != null) {
                target = node as TestInstance;
                setCaptured(node as TestInstance);
              }
            }}
          />
        )}
        {captured != null && createPortal(<li />, captured)}
      </>
    );
  }

  await renderWithAct(root, <App showTarget />);
  const [row] = findByType(root, "li");
  expect(row.parent).toBe(target);

  await renderWithAct(root, <App showTarget={false} />);
  expect(root.container.children).toEqual([]);
  // The portal children stay attached to the detached target.
  expect(row.parent).toBe(target);
  expect(target!.parent).toBeNull();
  expect(target!.children).toEqual([row]);

  await unmountWithAct(root);
  expect(row.parent).toBeNull();
});

test("createPortal rejects invalid targets", async () => {
  expect(() => createPortal(<li />, {})).toThrow(
    "createPortal(...): target must be a TestInstance (an element, a container or root.container) or a ref value of an element, but received an object ([object Object]).",
  );
  expect(() => createPortal(<li />, null as unknown as TestInstance)).toThrow("but received null.");
  expect(() => createPortal(<li />, "section" as unknown as TestInstance)).toThrow(
    "but received a string.",
  );
  for (const target of [{}, null, "section"]) {
    expect(getErrorClass(() => createPortal(<li />, target as TestInstance))).toBe(TypeError);
  }

  const unmountedRoot = createRoot();
  await renderWithAct(unmountedRoot, <section />);
  const unmountedContainer = unmountedRoot.container;
  const [unmountedHost] = findByType(unmountedRoot, "section");
  await unmountWithAct(unmountedRoot);
  expect(() => createPortal(<li />, unmountedContainer)).toThrow(
    "createPortal(...): the target belongs to a root that has been unmounted.",
  );
  expect(() => createPortal(<li />, unmountedHost)).toThrow(
    "the target belongs to a root that has been unmounted.",
  );
  expect(getErrorClass(() => createPortal(<li />, unmountedContainer))).toBe(Error);
  expect(getErrorClass(() => createPortal(<li />, unmountedHost))).toBe(Error);
});

test("createPortal rejects a target from another root", async () => {
  const otherRoot = createRoot();
  await renderWithAct(otherRoot, <div />);

  const onUncaughtError = jest.fn();
  const root = createRoot({ onUncaughtError });
  await expect(
    renderWithAct(root, <>{createPortal(<li />, otherRoot.container)}</>),
  ).rejects.toThrow(
    "createPortal(...): the target belongs to a different root. Portal into an element or container of the root rendering the portal.",
  );
  expect(
    await getRejectionClass(
      renderWithAct(root, <>{createPortal(<li id="again" />, otherRoot.container)}</>),
    ),
  ).toBe(Error);
  expect(otherRoot.container.children).toHaveLength(1);
});

test("a ref value from createRefValue works as a portal target", async () => {
  class FakeNativeView {
    readonly isNativeView = true;
  }
  const root = createRoot({ createRefValue: () => new FakeNativeView() });

  function App() {
    const [target, setTarget] = useState<FakeNativeView | null>(null);
    return (
      <>
        <section
          ref={(node: unknown) => {
            setTarget(node as FakeNativeView | null);
          }}
        />
        {target != null && createPortal(<li />, target)}
      </>
    );
  }

  await renderWithAct(root, <App />);
  const host = getHost(root);
  const [row] = findByType(root, "li");
  expect(row.parent).toBe(host);
  expect(host.children).toEqual([row]);
});

test("a portal can target an element rendered inside another portal", async () => {
  const root = createRoot();
  function Inner() {
    const [target, setTarget] = useState<TestInstance | null>(null);
    return (
      <>
        <ul ref={captureRef(setTarget)} />
        {target != null && createPortal(<li id="nested" />, target)}
      </>
    );
  }

  await renderWithAct(root, <>{createPortal(<Inner />, root.container)}</>);

  const [list] = findByType(root, "ul");
  const [row] = findByType(root, "li");
  expect(list.parent).toBe(root.container);
  expect(row.parent).toBe(list);
});

test("clearContainer keeps children that portals placed into the root container", () => {
  const container = createRootContainer({});
  const portalContainer: PortalContainer = { tag: Tag.PortalContainer, target: container };
  const create = (type: string) =>
    coreHostConfig.createInstance(type, {}, container, {} as never, {} as Fiber);

  const own = create("own");
  const portaled = create("portaled");
  mutationHostConfig.appendChildToContainer(container, own);
  mutationHostConfig.appendChildToContainer(portalContainer, portaled);

  mutationHostConfig.clearContainer(container);

  expect(container.children).toEqual([portaled]);
  expect(own.parent).toBeNull();
  expect(portaled.parent).toBe(container);
});
