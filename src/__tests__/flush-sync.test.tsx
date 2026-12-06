import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import { createContext, useContext, useEffect, useLayoutEffect, useState } from "react";

import { attachContainer, createContainer } from "../container";
import { flushSync } from "../flush-sync";
import { createPortal } from "../portal";
import { createRoot } from "../renderer";
import type { TestInstance } from "../test-instance";
import { act, renderWithAct, unmountWithAct } from "../test-utils/render";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  jest.restoreAllMocks();
});

function textOf(root: ReturnType<typeof createRoot>): string[] {
  return root.container.queryAll((node) => node.type === "li").map((node) => String(node.props.id));
}

test("flushSync commits inside act() before act() ends and returns fn's result", async () => {
  let setValue: (value: string) => void = () => {};
  function App() {
    const [value, setValueState] = useState("initial");
    setValue = setValueState;
    return <li id={value} />;
  }

  const root = createRoot();
  await renderWithAct(root, <App />);

  await act(() => {
    const result = flushSync(() => {
      setValue("next");
      return 42;
    });
    expect(result).toBe(42);
    expect(textOf(root)).toEqual(["next"]);

    setValue("later");
    expect(textOf(root)).toEqual(["next"]);
  });

  expect(textOf(root)).toEqual(["later"]);
});

test("layout effects and ref callbacks from the flushed commit run before flushSync returns", async () => {
  const log: string[] = [];
  let setShow: (value: boolean) => void = () => {};
  function App() {
    const [show, setShowState] = useState(false);
    setShow = setShowState;
    useLayoutEffect(() => {
      log.push(`layout:${String(show)}`);
    }, [show]);
    return show ? (
      <li
        id="shown"
        ref={() => {
          log.push("ref");
        }}
      />
    ) : null;
  }

  const root = createRoot();
  await renderWithAct(root, <App />);
  log.length = 0;

  await act(() => {
    flushSync(() => {
      setShow(true);
    });
    expect(log).toEqual(["ref", "layout:true"]);
  });
});

test("passive effects of the flushed commit run before flushSync returns", async () => {
  const log: string[] = [];
  let setValue: (value: string) => void = () => {};
  function App() {
    const [value, setValueState] = useState("initial");
    setValue = setValueState;
    useEffect(() => {
      log.push(`effect:${value}`);
    }, [value]);
    return <li id={value} />;
  }

  const root = createRoot();
  await renderWithAct(root, <App />);
  log.length = 0;

  await act(() => {
    flushSync(() => {
      setValue("next");
    });
    expect(log).toEqual(["effect:next"]);
  });
});

test("flushSync outside act() warns like any update outside act()", async () => {
  let setValue: (value: string) => void = () => {};
  function App() {
    const [value, setValueState] = useState("initial");
    setValue = setValueState;
    return <li id={value} />;
  }

  const root = createRoot();
  await renderWithAct(root, <App />);

  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  flushSync(() => {
    setValue("next");
  });

  expect(textOf(root)).toEqual(["next"]);
  expect(consoleError).toHaveBeenCalledWith(
    expect.stringContaining("not wrapped in act(...)"),
    expect.anything(),
  );
});

test("flushSync called during a commit logs React's error and the update lands after the commit", async () => {
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  let flushSyncThrew = false;

  function App() {
    const [count, setCount] = useState(0);
    return (
      <li
        id={String(count)}
        ref={() => {
          if (count === 0) {
            try {
              flushSync(() => {
                setCount(1);
              });
            } catch {
              flushSyncThrew = true;
            }
          }
        }}
      />
    );
  }

  const root = createRoot();
  await renderWithAct(root, <App />);

  expect(flushSyncThrew).toBe(false);
  expect(consoleError).toHaveBeenCalledWith(
    expect.stringContaining("flushSync was called from inside a lifecycle method."),
  );
  expect(textOf(root)).toEqual(["1"]);
});

test("flushSync called during a render logs React's error, returns fn's result and the update lands later", async () => {
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  let setValue: (value: string) => void = () => {};
  function Target() {
    const [value, setValueState] = useState("initial");
    setValue = setValueState;
    return <li id={value} />;
  }

  let flushSyncCalled = false;
  let flushSyncThrew = false;
  let result: number | null = null;
  let valueAfterFlushSync: string[] = [];
  function Caller({ trigger }: { trigger: boolean }) {
    if (trigger && !flushSyncCalled) {
      flushSyncCalled = true;
      try {
        result = flushSync(() => {
          setValue("next");
          return 42;
        });
        valueAfterFlushSync = textOf(root);
      } catch {
        flushSyncThrew = true;
      }
    }
    return null;
  }

  const root = createRoot();
  await renderWithAct(
    root,
    <>
      <Target />
      <Caller trigger={false} />
    </>,
  );
  await renderWithAct(
    root,
    <>
      <Target />
      <Caller trigger />
    </>,
  );

  expect(flushSyncThrew).toBe(false);
  expect(result).toBe(42);
  expect(valueAfterFlushSync).toEqual(["initial"]);
  expect(consoleError).toHaveBeenCalledWith(
    expect.stringContaining("flushSync was called from inside a lifecycle method."),
  );
  expect(textOf(root)).toEqual(["next"]);
});

test("flushSync that renders rows into a portal puts them in the target before returning", async () => {
  let setRows: (rows: string[]) => void = () => {};
  const cell = createContainer("cell");
  function App() {
    const [rows, setRowsState] = useState<string[]>([]);
    setRows = setRowsState;
    return (
      <>
        {createPortal(
          rows.map((id) => <li key={id} id={id} />),
          cell,
        )}
      </>
    );
  }

  const root = createRoot();
  await renderWithAct(root, <App />);

  await act(() => {
    flushSync(() => {
      setRows(["a", "b"]);
    });
    expect(cell.children.map((child) => String((child as TestInstance).props.id))).toEqual([
      "a",
      "b",
    ]);
  });
});

test("end to end: a native-list stand-in binds rows with flushSync into portal targets", async () => {
  const Theme = createContext("default");

  class FakeNativeList {
    constructor(readonly cell: TestInstance) {}
    bindRows: ((ids: string[]) => void) | null = null;
  }

  function Row({ id }: { id: string }) {
    const theme = useContext(Theme);
    return (
      <li id={id} title={theme}>
        {id}
      </li>
    );
  }

  function List() {
    const [cell] = useState(() => createContainer("cell"));
    const [rows, setRows] = useState<string[]>([]);

    useLayoutEffect(() => {
      attachContainer(cell, root.container.queryAll((node) => node.type === "ul")[0]);
      nativeList = new FakeNativeList(cell);
      nativeList.bindRows = (ids) => {
        flushSync(() => {
          setRows(ids);
        });
      };
    }, [cell]);

    return (
      <>
        <ul />
        {createPortal(
          rows.map((id) => <Row key={id} id={id} />),
          cell,
        )}
      </>
    );
  }

  let nativeList: FakeNativeList | null = null;
  const root = createRoot();
  await renderWithAct(
    root,
    <Theme value="dark">
      <List />
    </Theme>,
  );

  expect(nativeList).not.toBeNull();
  const list = nativeList!;

  await act(() => {
    list.bindRows!(["a", "b", "c"]);
    expect(textOf(root)).toEqual(["a", "b", "c"]);
  });

  const rows = root.container.queryAll((node) => node.type === "li");
  for (const row of rows) {
    expect(row.parent).toBe(list.cell);
    let node: TestInstance = row;
    while (node.parent != null) node = node.parent;
    expect(node).toBe(root.container);
    expect(row.props.title).toBe("dark");
  }

  await act(() => {
    list.bindRows!(["c"]);
  });
  expect(textOf(root)).toEqual(["c"]);
  expect(rows[0].parent).toBeNull();
  expect(rows[1].parent).toBeNull();
  expect(list.cell.children).toEqual([rows[2]]);

  await unmountWithAct(root);
  expect(rows[2].parent).toBeNull();
  expect(list.cell.children).toEqual([]);
});

test("flushSync called during a commit does not log the lifecycle error in production", async () => {
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  const originalEnv = process.env.NODE_ENV;

  function App() {
    const [count, setCount] = useState(0);
    return (
      <li
        id={String(count)}
        ref={() => {
          if (count === 0) {
            process.env.NODE_ENV = "production";
            try {
              flushSync(() => {
                setCount(1);
              });
            } finally {
              process.env.NODE_ENV = originalEnv;
            }
          }
        }}
      />
    );
  }

  const root = createRoot();
  await renderWithAct(root, <App />);

  expect(consoleError).not.toHaveBeenCalledWith(
    expect.stringContaining("flushSync was called from inside a lifecycle method."),
  );
  expect(textOf(root)).toEqual(["1"]);
});
