import { beforeEach, expect } from "@jest/globals";
import * as React from "react";

import { createRoot } from "../renderer";
import { testGateReact19_3 } from "../test-utils/react-version";
import { act, renderWithAct } from "../test-utils/render";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

testGateReact19_3(
  "ViewTransition finishes before the next plain update, which does not warn about a cancelled transition",
  async () => {
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(String(args[0]));
    };

    let setLabel: React.Dispatch<React.SetStateAction<string>> | undefined;

    function App() {
      const [label, setState] = React.useState("A");
      setLabel = setState;

      return (
        <React.ViewTransition name="leaky-box">
          <div>{label}</div>
        </React.ViewTransition>
      );
    }

    try {
      const renderer = createRoot();
      await renderWithAct(renderer, <App />);

      await act(() => {
        React.startTransition(() => setLabel?.("B"));
      });
      await act(() => {
        setLabel?.("C");
      });

      expect(warnings).toEqual([]);
    } finally {
      console.warn = originalWarn;
    }
  },
);
