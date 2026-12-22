import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import {
  Activity,
  Component,
  createElement,
  Fragment,
  type ReactElement,
  type ReactNode,
  useState,
} from "react";

import { attachContainer, createContainer } from "../container";
import type { RootOptions, ValidateElementInfo, ValidateTextInfo } from "../index";
import { createPortal } from "../portal";
import type { Props } from "../reconciler";
import { createRoot } from "../renderer";
import { testGateReact19_2 } from "../test-utils/react-version";
import { act, getRootInstance, renderWithAct } from "../test-utils/render";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? <p>Fallback</p> : this.props.children;
  }
}

const elementError = new Error("Rejected element");
const textError = new Error("Rejected text");

const validateElement = ({ type, props }: ValidateElementInfo) => {
  if (type === "hr" || props.title === "rejected") {
    throw elementError;
  }
};

const validateText = ({ text }: ValidateTextInfo) => {
  if (text === "rejected") {
    throw textError;
  }
};

type Scenario = {
  name: string;
  before: ReactElement | null;
  after: ReactElement;
  error: Error;
};

const scenarios: Scenario[] = [
  {
    name: "mounting a rejected element",
    before: null,
    after: (
      <section>
        <hr />
      </section>
    ),
    error: elementError,
  },
  {
    name: "mounting rejected text",
    before: null,
    after: <section>rejected</section>,
    error: textError,
  },
  {
    name: "appending a rejected element",
    before: (
      <section>
        <i />
        {null}
      </section>
    ),
    after: (
      <section>
        <i />
        <hr />
      </section>
    ),
    error: elementError,
  },
  {
    name: "inserting a rejected element before an existing one",
    before: (
      <section>
        {null}
        <i />
      </section>
    ),
    after: (
      <section>
        <hr />
        <i />
      </section>
    ),
    error: elementError,
  },
  {
    name: "appending rejected text",
    before: (
      <section>
        <i />
        {null}
      </section>
    ),
    after: (
      <section>
        <i />
        rejected
      </section>
    ),
    error: textError,
  },
  {
    name: "inserting rejected text before an existing element",
    before: (
      <section>
        {null}
        <i />
      </section>
    ),
    after: (
      <section>
        rejected
        <i />
      </section>
    ),
    error: textError,
  },
  {
    name: "changing props to a rejected value",
    before: <section title="allowed" />,
    after: <section title="rejected" />,
    error: elementError,
  },
  {
    name: "changing text to a rejected value",
    before: <section>allowed</section>,
    after: <section>rejected</section>,
    error: textError,
  },
];

async function runScenario(
  { before, after }: Scenario,
  options: RootOptions,
  wrap: (children: ReactNode) => ReactElement,
) {
  const root = createRoot({ validateElement, validateText, ...options });
  let change: () => void = () => {};

  function Stateful() {
    const [changed, setChanged] = useState(false);
    change = () => {
      setChanged(true);
    };
    return changed ? after : before;
  }

  if (before === null) {
    return { root, result: renderWithAct(root, wrap(after)) };
  }

  await renderWithAct(root, wrap(<Stateful />));
  return {
    root,
    result: act(() => {
      change();
    }),
  };
}

describe.each(scenarios)("$name", (scenario) => {
  test("rejects act() with the thrown error", async () => {
    const { result } = await runScenario(scenario, {}, (children) => <>{children}</>);

    await expect(result).rejects.toBe(scenario.error);
  });

  test("is handled by an error boundary", async () => {
    const onCaughtError = jest.fn();
    const { root, result } = await runScenario(scenario, { onCaughtError }, (children) => (
      <ErrorBoundary>{children}</ErrorBoundary>
    ));
    await result;

    expect(root.container).toMatchInlineSnapshot(`
      <>
        <p>
          Fallback
        </p>
      </>
    `);
    expect(onCaughtError).toHaveBeenCalledWith(scenario.error, expect.anything());
  });
});

test("a rejected props update keeps the old props", async () => {
  const root = createRoot({ validateElement });
  await renderWithAct(root, <div title="allowed" />);
  const element = getRootInstance(root);

  await expect(renderWithAct(root, <div title="rejected" />)).rejects.toBe(elementError);

  expect(element.props).toEqual({ title: "allowed" });
});

test("a rejected text update keeps the old text", async () => {
  const root = createRoot({ validateText });
  await renderWithAct(root, <div>allowed</div>);
  const element = getRootInstance(root);

  await expect(renderWithAct(root, <div>rejected</div>)).rejects.toBe(textError);

  expect(element.children).toEqual(["allowed"]);
});

describe("parentType", () => {
  function recordParentTypes() {
    let parentTypes: Record<string, string | null> = {};
    const root = createRoot({
      validateElement: ({ props, parentType }) => {
        parentTypes[String(props.id)] = parentType;
      },
      validateText: ({ text, parentType }) => {
        parentTypes[text] = parentType;
      },
    });

    async function renderAndRecord(element: ReactElement) {
      parentTypes = {};
      await renderWithAct(root, element);
      return parentTypes;
    }

    return { root, renderAndRecord };
  }

  test("is the direct host parent's type on creation and updates", async () => {
    const { renderAndRecord } = recordParentTypes();
    const cell = createContainer("Cell");

    function Label({ children }: { children: ReactNode }) {
      return <Fragment>{children}</Fragment>;
    }

    function App({ version }: { version: string }) {
      const data = { "data-version": version };
      return (
        <>
          {`root text ${version}`}
          <div id="top" {...data}>
            <Label>
              <span id="nested" {...data}>
                <Label>{`nested text ${version}`}</Label>
              </span>
            </Label>
          </div>
          {createPortal(
            <Label>
              {`portal text ${version}`}
              <li id="portal" {...data}>
                <b id="portal nested" {...data} />
              </li>
            </Label>,
            cell,
          )}
        </>
      );
    }

    const expected = (version: string) => ({
      [`root text ${version}`]: null,
      top: null,
      nested: "div",
      [`nested text ${version}`]: "span",
      [`portal text ${version}`]: "Cell",
      portal: "Cell",
      "portal nested": "li",
    });

    expect(await renderAndRecord(<App version="1" />)).toEqual(expected("1"));
    expect(await renderAndRecord(<App version="2" />)).toEqual(expected("2"));
  });

  test.each(["ROOT", ""])(
    "is %j, not null, inside an element or portal container of that type",
    async (type) => {
      const { root, renderAndRecord } = recordParentTypes();
      const cell = createContainer(type);

      function App({ version }: { version: string }) {
        const data = { "data-version": version };
        return (
          <>
            {createElement(
              type || "View",
              { id: "host", ...data },
              createElement("item", { id: "child", ...data }),
              `child text ${version}`,
            )}
            {createPortal(
              <>
                {createElement("item", { id: "portal child", ...data })}
                {`portal text ${version}`}
              </>,
              cell,
            )}
          </>
        );
      }

      const expected = (version: string) => ({
        host: null,
        child: type || "View",
        [`child text ${version}`]: type || "View",
        "portal child": type,
        [`portal text ${version}`]: type,
      });

      expect(await renderAndRecord(<App version="1" />)).toEqual(expected("1"));
      attachContainer(cell, root.container);
      expect(await renderAndRecord(<App version="2" />)).toEqual(expected("2"));
    },
  );
});

describe("with textComponentTypes", () => {
  test("the built-in check runs before validateText", async () => {
    const validate = jest.fn<(text: ValidateTextInfo) => void>();
    const root = createRoot({ textComponentTypes: ["Text"], validateText: validate });

    await expect(renderWithAct(root, <div>rejected</div>)).rejects.toThrow(
      'Text strings must be rendered within a <Text> component. Detected attempt to render "rejected" string within a <div> component.',
    );
    expect(validate).not.toHaveBeenCalled();
  });

  test("validateText can reject allowed text", async () => {
    const root = createRoot({ textComponentTypes: ["Text"], validateText });

    await expect(renderWithAct(root, createElement("Text", null, "rejected"))).rejects.toBe(
      textError,
    );
  });
});

test("validateText can replace publicTextComponentTypes with a custom message", async () => {
  const textComponentTypes = ["RCTText", "RCTVirtualText"];
  const root = createRoot({
    validateText: ({ text, parentType }) => {
      if (parentType === null || !textComponentTypes.includes(parentType)) {
        throw new Error(`Wrap "${text}" in <Text>.`);
      }
    },
  });

  await renderWithAct(root, createElement("RCTText", null, "Hello!"));
  expect(root.container).toMatchInlineSnapshot(`
    <>
      <RCTText>
        Hello!
      </RCTText>
    </>
  `);

  await expect(renderWithAct(root, <div>Hello!</div>)).rejects.toThrow('Wrap "Hello!" in <Text>.');
  await expect(renderWithAct(root, <>Loose</>)).rejects.toThrow('Wrap "Loose" in <Text>.');
});

describe("with transformHiddenInstanceProps", () => {
  const transformHiddenInstanceProps = ({ props }: { props: Props }) => ({
    ...props,
    title: "hidden",
  });

  function App({ mode, title }: { mode: "hidden" | "visible"; title: string }) {
    return (
      <Activity mode={mode}>
        <div title={title} data-title={title} />
      </Activity>
    );
  }

  async function renderHidden(validate: (element: ValidateElementInfo) => void) {
    const root = createRoot({ transformHiddenInstanceProps, validateElement: validate });
    await renderWithAct(root, <App mode="visible" title="first" />);
    await renderWithAct(root, <App mode="hidden" title="first" />);
    return { root, element: getRootInstance(root) };
  }

  testGateReact19_2("validateElement gets the original props of a hidden element", async () => {
    const titles: unknown[] = [];
    const { root, element } = await renderHidden(({ props }) => {
      titles.push(props.title);
    });
    titles.length = 0;

    await renderWithAct(root, <App mode="hidden" title="second" />);

    expect(titles).toContain("second");
    expect(titles).not.toContain("hidden");
    expect(element.props.title).toBe("hidden");
  });

  testGateReact19_2("a rejected update of a hidden element keeps the old props", async () => {
    const { root, element } = await renderHidden(validateElement);

    await expect(renderWithAct(root, <App mode="hidden" title="rejected" />)).rejects.toBe(
      elementError,
    );

    expect(element.props).toEqual({ title: "hidden", "data-title": "first" });
  });
});
