import { beforeEach, expect, jest, test } from "@jest/globals";
import {
  createElement,
  createRef,
  forwardRef,
  Fragment,
  type FragmentInstance,
  Suspense,
  use,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Fiber } from "react-reconciler";

import { Tag } from "../constants";
import type { Container } from "../reconciler";
import { coreHostConfig } from "../reconciler/core";
import { createRoot } from "../renderer";
import type { TestInstance } from "../test-instance";
import { testGateReact19_3 } from "../test-utils/react-version";
import { act, getRootInstance, renderWithAct } from "../test-utils/render";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

class FakeNativeView {
  readonly listeners: Array<() => void> = [];

  addListener(listener: () => void) {
    this.listeners.push(listener);
  }
}

test("refs receive the created value, callback refs, object refs and imperative handles", async () => {
  const created = new FakeNativeView();
  const createRefValue = jest.fn(() => created);

  const callbackRef = jest.fn<(node: unknown) => void>();
  const objectRef = createRef<FakeNativeView>();
  const handleRef = createRef<{ view: unknown }>();

  const WithHandle = forwardRef<{ view: unknown }>(function WithHandle(_props, ref) {
    const inner = useRef<HTMLElement>(null);
    useImperativeHandle(ref, () => ({ view: inner.current }), []);
    return <i ref={inner} />;
  });

  const root = createRoot({ createRefValue });
  await renderWithAct(
    root,
    <>
      <div ref={callbackRef} />
      <span ref={objectRef} />
      <WithHandle ref={handleRef} />
    </>,
  );

  expect(callbackRef).toHaveBeenCalledWith(created);
  expect(objectRef.current).toBe(created);
  expect(handleRef.current?.view).toBe(created);
  expect(createRefValue).toHaveBeenCalledTimes(3);
});

test("refValue is the TestInstance by default", async () => {
  const root = createRoot();
  const ref = createRef<TestInstance>();
  await renderWithAct(root, <div ref={ref} />);

  const element = getRootInstance(root);
  expect(element.refValue).toBe(element);
  expect(ref.current).toBe(element);
});

test("createRefValue returning undefined falls back to the TestInstance", async () => {
  const root = createRoot({ createRefValue: () => undefined });
  const ref = createRef<TestInstance>();
  await renderWithAct(root, <div ref={ref} />);

  const element = getRootInstance(root);
  expect(ref.current).toBe(element);
  expect(element.refValue).toBe(element);
});

test("createRefValue returning null gives null", async () => {
  const root = createRoot({ createRefValue: () => null });
  const ref = createRef<HTMLElement>();
  await renderWithAct(root, <div ref={ref} />);

  expect(ref.current).toBeNull();
  expect(getRootInstance(root).refValue).toBeNull();
});

test("createRefValue receives the TestInstance of the host element", async () => {
  const received: TestInstance[] = [];
  const root = createRoot({
    createRefValue: (instance) => {
      received.push(instance);
      return undefined;
    },
  });
  await renderWithAct(root, <div ref={() => {}} id="a" />);

  expect(received).toEqual([getRootInstance(root)]);
  expect(received[0].type).toBe("div");
  expect(received[0].props.id).toBe("a");
});

test("createRefValue is called once per host instance across re-renders and ref changes", async () => {
  const createRefValue = jest.fn(() => new FakeNativeView());
  const seen: unknown[] = [];

  let rerender: () => void = () => {};
  function App() {
    const [count, setCount] = useState(0);
    rerender = () => {
      setCount((value) => value + 1);
    };
    return <div id={String(count)} ref={(node) => void seen.push(node)} />;
  }

  const root = createRoot({ createRefValue });
  await renderWithAct(root, <App />);
  await act(() => {
    rerender();
  });
  await act(() => {
    rerender();
  });

  expect(createRefValue).toHaveBeenCalledTimes(1);
  expect(seen.length).toBeGreaterThan(1);
  expect(new Set(seen.filter((node) => node != null)).size).toBe(1);
  expect(getRootInstance(root).refValue).toBe(seen[0]);
});

test("createRefValue is called once when a Suspense boundary hides and unhides the host element", async () => {
  const createRefValue = jest.fn(() => new FakeNativeView());
  const seen: unknown[] = [];

  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });

  function Suspender({ suspend }: { suspend: boolean }) {
    if (suspend) {
      use(promise);
    }
    return null;
  }

  let setSuspend: (value: boolean) => void = () => {};
  function App() {
    const [suspend, set] = useState(false);
    setSuspend = set;
    return (
      <Suspense fallback={<span>Loading</span>}>
        <div ref={(node) => void seen.push(node)} />
        <Suspender suspend={suspend} />
      </Suspense>
    );
  }

  const root = createRoot({ createRefValue });
  await renderWithAct(root, <App />);
  await act(() => {
    setSuspend(true);
  });
  await act(() => {
    resolve();
    setSuspend(false);
  });

  expect(createRefValue).toHaveBeenCalledTimes(1);
  expect(seen.filter((node) => node != null).length).toBeGreaterThan(1);
  expect(new Set(seen.filter((node) => node != null)).size).toBe(1);
});

test("createRefValue is called once per host instance in StrictMode and both ref attaches get the same value", async () => {
  const createRefValue = jest.fn(() => new FakeNativeView());
  const seen: unknown[] = [];

  const root = createRoot({ createRefValue, isStrictMode: true });
  await renderWithAct(root, <div ref={(node) => void seen.push(node)} />);

  const attached = seen.filter((node) => node != null);
  expect(createRefValue).toHaveBeenCalledTimes(1);
  expect(attached.length).toBeGreaterThan(1);
  expect(new Set(attached).size).toBe(1);
  expect(getRootInstance(root).refValue).toBe(attached[0]);
});

test("a key change remounts the host element, which gets a new ref value", async () => {
  const createRefValue = jest.fn(() => new FakeNativeView());
  const ref = createRef<FakeNativeView>();

  const root = createRoot({ createRefValue });
  await renderWithAct(root, <div key="a" ref={ref} />);
  const first = ref.current;
  expect(first).toBeInstanceOf(FakeNativeView);
  expect(createRefValue).toHaveBeenCalledTimes(1);

  await act(() => {
    root.render(<div key="b" ref={ref} />);
  });

  expect(createRefValue).toHaveBeenCalledTimes(2);
  expect(ref.current).toBeInstanceOf(FakeNativeView);
  expect(ref.current).not.toBe(first);
  expect(getRootInstance(root).refValue).toBe(ref.current);
});

test("refValue creates the value on demand and a ref attached later receives it", async () => {
  const createRefValue = jest.fn(() => new FakeNativeView());
  const root = createRoot({ createRefValue });

  let setRefEnabled: (value: boolean) => void = () => {};
  const ref = createRef<FakeNativeView>();
  function App() {
    const [enabled, set] = useState(false);
    setRefEnabled = set;
    return <div ref={enabled ? ref : null} />;
  }

  await renderWithAct(root, <App />);
  expect(createRefValue).not.toHaveBeenCalled();

  const element = getRootInstance(root);
  const value = element.refValue;
  expect(value).toBeInstanceOf(FakeNativeView);
  expect(createRefValue).toHaveBeenCalledTimes(1);

  await act(() => {
    setRefEnabled(true);
  });
  expect(ref.current).toBe(value);
  expect(element.refValue).toBe(value);
  expect(createRefValue).toHaveBeenCalledTimes(1);
});

test("createRefValue is not called for text nodes or the container", async () => {
  const createRefValue = jest.fn(() => new FakeNativeView());
  const root = createRoot({ createRefValue, textComponentTypes: ["Text"] });
  await renderWithAct(root, createElement("Text", null, "hello"));

  expect(root.container.refValue).toBeNull();
  expect(createRefValue).not.toHaveBeenCalled();

  const container: Container = {
    tag: Tag.Container,
    parent: null,
    children: [],
    isHidden: false,
    config: { createRefValue },
  };
  const textInstance = coreHostConfig.createTextInstance(
    "hello",
    container,
    { type: "ROOT", config: {}, isInsideText: false },
    {} as Fiber,
  );
  expect(coreHostConfig.getPublicInstance(textInstance)).toBeNull();
  expect(createRefValue).not.toHaveBeenCalled();
});

test("an error thrown by createRefValue fails the commit and nothing is cached", async () => {
  const createRefValue = jest.fn((): FakeNativeView => {
    throw new Error("boom");
  });

  const root = createRoot({ createRefValue });
  await expect(renderWithAct(root, <div ref={() => {}} />)).rejects.toThrow("boom");

  expect(createRefValue).toHaveBeenCalledTimes(1);
});

test("an error thrown by createRefValue propagates from refValue and the next read retries", async () => {
  let shouldThrow = true;
  const createRefValue = jest.fn(() => {
    if (shouldThrow) {
      throw new Error("boom");
    }
    return new FakeNativeView();
  });

  const root = createRoot({ createRefValue });
  await renderWithAct(root, <div />);
  const element = getRootInstance(root);

  expect(() => element.refValue).toThrow("boom");
  expect(createRefValue).toHaveBeenCalledTimes(1);

  shouldThrow = false;
  const value = element.refValue;
  expect(value).toBeInstanceOf(FakeNativeView);
  expect(createRefValue).toHaveBeenCalledTimes(2);
  expect(element.refValue).toBe(value);
  expect(createRefValue).toHaveBeenCalledTimes(2);
});

test("createRefValue returning a primitive fails the commit with a clear error", async () => {
  const createRefValue = jest.fn(() => "not-an-object" as unknown as object);

  const root = createRoot({ createRefValue });
  await expect(renderWithAct(root, <div ref={() => {}} />)).rejects.toThrow(
    "createRefValue must return an object, null, or undefined, but returned string for <div>.",
  );
});

test("createRefValue returning a primitive throws from refValue and nothing is cached", async () => {
  const createRefValue = jest.fn(() => 42 as unknown as object);

  const root = createRoot({ createRefValue });
  await renderWithAct(root, <div />);
  const element = getRootInstance(root);

  expect(() => element.refValue).toThrow(
    "createRefValue must return an object, null, or undefined, but returned number for <div>.",
  );
  expect(() => element.refValue).toThrow(TypeError);
  expect(createRefValue).toHaveBeenCalledTimes(2);
});

test("createRefValue reading refValue of its own element throws a clear error and recovers", async () => {
  let shouldReadSelf = true;
  const createRefValue = jest.fn((instance: TestInstance) => {
    if (shouldReadSelf) {
      return instance.refValue;
    }
    return { custom: true };
  });

  const root = createRoot({ createRefValue });
  await renderWithAct(root, <div />);
  const element = getRootInstance(root);

  expect(() => element.refValue).toThrow(
    "createRefValue must not read refValue of the element it is creating (<div>).",
  );

  shouldReadSelf = false;
  expect(element.refValue).toEqual({ custom: true });
});

test("a component with a native-style ref can use the ref value from its ref callback and layout effect", async () => {
  class FakeNativeInput {
    onTextChanged: ((text: string) => void) | null = null;
    onBeforeTextChange: ((text: string) => boolean) | null = null;
    readonly listeners: Array<(text: string) => void> = [];

    addOnTextChangedListener(listener: (text: string) => void) {
      this.listeners.push(listener);
    }

    changeText(text: string) {
      for (const listener of this.listeners) {
        listener(text);
      }
      this.onTextChanged?.(text);
    }
  }

  function Input() {
    const [text, setText] = useState("");
    const [committed, setCommitted] = useState("");
    const inputRef = useRef<FakeNativeInput | null>(null);

    const attach = (input: FakeNativeInput | null) => {
      inputRef.current = input;
      input?.addOnTextChangedListener(setText);
    };

    useLayoutEffect(() => {
      inputRef.current!.onTextChanged = (value) => {
        setCommitted(`committed:${value}`);
      };
    }, []);

    return (
      <div ref={attach}>
        {text}|{committed}
      </div>
    );
  }

  const root = createRoot({
    createRefValue: (instance) => (instance.type === "div" ? new FakeNativeInput() : undefined),
  });
  await renderWithAct(root, <Input />);

  const input = getRootInstance(root).refValue as FakeNativeInput;
  expect(input).toBeInstanceOf(FakeNativeInput);
  expect(input.listeners).toHaveLength(1);

  await act(() => {
    input.changeText("hi");
  });
  expect(getRootInstance(root).children).toEqual(["hi", "|", "committed:hi"]);
});

test("the ref value is registered so React can resolve it back to the host instance", () => {
  const value = new FakeNativeView();
  const container: Container = {
    tag: Tag.Container,
    parent: null,
    children: [],
    isHidden: false,
    config: { createRefValue: () => value },
  };
  const fiber = {} as Fiber;
  const instance = coreHostConfig.createInstance(
    "div",
    {},
    container,
    { type: "ROOT", config: container.config, isInsideText: false },
    fiber,
  );

  const publicInstance = coreHostConfig.getPublicInstance(instance);

  expect(publicInstance).toBe(value);
  expect(coreHostConfig.getInstanceFromNode(value)).toBe(fiber);
});

testGateReact19_3("fragment refs work with host elements that have ref values", async () => {
  const value = new FakeNativeView();
  const fragmentRef = createRef<FragmentInstance>();
  const hostRef = createRef<FakeNativeView>();

  const root = createRoot({ createRefValue: () => value });
  await renderWithAct(
    root,
    <Fragment ref={fragmentRef}>
      <div ref={hostRef} />
    </Fragment>,
  );

  expect(fragmentRef.current).not.toBeNull();
  expect(hostRef.current).toBe(value);
  expect(getRootInstance(root).refValue).toBe(value);
});
