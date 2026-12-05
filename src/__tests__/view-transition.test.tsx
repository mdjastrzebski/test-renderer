import { beforeEach, expect, jest, test } from "@jest/globals";
import * as React from "react";

import { Tag } from "../constants";
import { TestReconciler } from "../reconciler";
import { viewTransitionHostConfig } from "../reconciler/view-transitions";
import { createRoot } from "../renderer";
import { testGateReact19_3 } from "../test-utils/react-version";
import { act, renderWithAct } from "../test-utils/render";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

testGateReact19_3("ViewTransition updates content inside startTransition", async () => {
  let setLabel: React.Dispatch<React.SetStateAction<string>> | undefined;

  function App() {
    const [label, setState] = React.useState("A");
    setLabel = setState;

    return (
      <React.ViewTransition>
        <div>{label}</div>
      </React.ViewTransition>
    );
  }

  const renderer = createRoot();

  await renderWithAct(renderer, <App />);
  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        A
      </div>
    </>
  `);

  await act(() => {
    React.startTransition(() => {
      setLabel?.("B");
    });
  });

  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        B
      </div>
    </>
  `);
});

testGateReact19_3(
  "ViewTransition completing on a microtask still flushes passive effects",
  async () => {
    const effects: string[] = [];
    let setCount: React.Dispatch<React.SetStateAction<number>> | undefined;

    function App() {
      const [count, setState] = React.useState(0);
      setCount = setState;

      React.useEffect(() => {
        effects.push(`effect:${String(count)}`);
        return () => {
          effects.push(`cleanup:${String(count)}`);
        };
      }, [count]);

      return (
        <React.ViewTransition name="effects-box">
          <div>{count}</div>
        </React.ViewTransition>
      );
    }

    const renderer = createRoot();
    await renderWithAct(renderer, <App />);

    await act(() => {
      React.startTransition(() => setCount?.(1));
    });

    expect(effects).toEqual(["effect:0", "cleanup:0", "effect:1"]);
  },
);

testGateReact19_3("ViewTransition fires onEnter, onUpdate and onExit", async () => {
  const events: string[] = [];
  let setVisible: React.Dispatch<React.SetStateAction<boolean>> | undefined;
  let setLabel: React.Dispatch<React.SetStateAction<string>> | undefined;

  function App() {
    const [visible, _setVisible] = React.useState(false);
    const [label, _setLabel] = React.useState("A");
    setVisible = _setVisible;
    setLabel = _setLabel;

    return (
      <div>
        {visible ? (
          <React.ViewTransition
            name="panel"
            onEnter={() => {
              events.push("enter");
            }}
            onExit={() => {
              events.push("exit");
            }}
            onUpdate={() => {
              events.push("update");
            }}
          >
            <div>{label}</div>
          </React.ViewTransition>
        ) : null}
      </div>
    );
  }

  const renderer = createRoot();
  await renderWithAct(renderer, <App />);
  expect(events).toEqual([]);

  await act(() => {
    React.startTransition(() => setVisible?.(true));
  });
  expect(events).toEqual(["enter"]);

  await act(() => {
    React.startTransition(() => setLabel?.("B"));
  });
  expect(events).toEqual(["enter", "update"]);

  await act(() => {
    React.startTransition(() => setVisible?.(false));
  });
  expect(events).toEqual(["enter", "update", "exit"]);
});

testGateReact19_3(
  "ViewTransition does not fire onUpdate for a sibling whose content did not change",
  async () => {
    const events: string[] = [];
    let setLabel: React.Dispatch<React.SetStateAction<string>> | undefined;

    function App() {
      const [label, setState] = React.useState("A");
      setLabel = setState;

      return (
        <div>
          <React.ViewTransition
            name="changing"
            onUpdate={() => {
              events.push("changing-update");
            }}
          >
            <div>{label}</div>
          </React.ViewTransition>
          <React.ViewTransition
            name="static"
            onUpdate={() => {
              events.push("static-update");
            }}
          >
            <div>static</div>
          </React.ViewTransition>
        </div>
      );
    }

    const renderer = createRoot();
    await renderWithAct(renderer, <App />);

    await act(() => {
      React.startTransition(() => setLabel?.("B"));
    });

    expect(events).toEqual(["changing-update"]);
  },
);

testGateReact19_3(
  "a synchronous update coalesced with a pending transition converges without firing onUpdate",
  async () => {
    let setLabel: React.Dispatch<React.SetStateAction<string>> | undefined;
    const events: string[] = [];

    function App() {
      const [label, setState] = React.useState("A");
      setLabel = setState;

      return (
        <React.ViewTransition
          name="box"
          onUpdate={() => {
            events.push("update");
          }}
        >
          <div>{label}</div>
        </React.ViewTransition>
      );
    }

    const renderer = createRoot();
    await renderWithAct(renderer, <App />);

    await act(() => {
      React.startTransition(() => setLabel?.("B"));
      TestReconciler.flushSyncFromReconciler(() => setLabel?.("C"));
    });

    expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        C
      </div>
    </>
  `);
    expect(events).toEqual([]);
  },
);

test("startViewTransition finishes without the callbacks production builds omit", async () => {
  const flushPassiveEffects = jest.fn(() => false);
  const reportError = jest.fn();

  const transition = viewTransitionHostConfig.startViewTransition(
    null,
    { tag: Tag.Container, parent: null, children: [], isHidden: false, config: {} },
    null,
    () => {},
    () => {},
    () => {},
    () => {},
    flushPassiveEffects,
    reportError,
    null,
    null,
  );

  await transition.finished;

  expect(flushPassiveEffects).toHaveBeenCalledTimes(1);
  expect(reportError).not.toHaveBeenCalled();
});

test("stopViewTransition skips the deferred flushes and still resolves finished", async () => {
  const flushes = jest.fn();
  const reportError = jest.fn();
  const listener = jest.fn();

  const transition = viewTransitionHostConfig.startViewTransition(
    null,
    { tag: Tag.Container, parent: null, children: [], isHidden: false, config: {} },
    null,
    flushes,
    flushes,
    flushes,
    flushes,
    flushes,
    reportError,
    null,
    null,
  );
  viewTransitionHostConfig.addViewTransitionFinishedListener(transition, listener);

  viewTransitionHostConfig.stopViewTransition(transition);
  await transition.finished;
  await Promise.resolve();

  expect(flushes).not.toHaveBeenCalled();
  expect(reportError).not.toHaveBeenCalled();
  expect(listener).toHaveBeenCalledTimes(1);
});
