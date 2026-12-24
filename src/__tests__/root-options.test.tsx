import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import { Component, Suspense, use, useEffect, useId } from "react";

import { flushSync } from "../flush-sync";
import type { Props } from "../reconciler";
import { createRoot } from "../renderer";
import { act, renderWithAct } from "../test-utils/render";

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

test("isStrictMode option double-invokes renders and effects", async () => {
  let renderCount = 0;
  let effectCount = 0;

  function Counter() {
    renderCount++;
    useEffect(() => {
      effectCount++;
    }, []);
    return <div>Count: {renderCount}</div>;
  }

  const renderer = createRoot({ isStrictMode: true });
  await renderWithAct(renderer, <Counter />);

  expect(renderCount).toBe(2);
  expect(effectCount).toBe(2);
});

test("identifierPrefix option prefixes useId values", async () => {
  let capturedId: string | undefined;

  function ComponentWithId() {
    capturedId = useId();
    return <div id={capturedId}>Content</div>;
  }

  const renderer = createRoot({ identifierPrefix: "test-prefix-" });
  await renderWithAct(renderer, <ComponentWithId />);

  expect(capturedId).toBeDefined();
  expect(capturedId).toContain("test-prefix-");
});

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

test("onCaughtError is called when error is caught by Error Boundary", async () => {
  const onCaughtError = jest.fn();

  function ThrowingComponent(): React.ReactNode {
    throw new Error("Test caught error");
  }

  const renderer = createRoot({ onCaughtError });
  await renderWithAct(
    renderer,
    <ErrorBoundary fallback={<div>Error caught</div>}>
      <ThrowingComponent />
    </ErrorBoundary>,
  );

  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        Error caught
      </div>
    </>
  `);

  expect(onCaughtError).toHaveBeenCalledTimes(1);
  expect(onCaughtError.mock.calls[0]?.[0]).toBeInstanceOf(Error);
  expect(onCaughtError.mock.calls[0]?.[0]).toHaveProperty("message", "Test caught error");
});

function AsyncStatus({ promise }: { promise: Promise<void> }) {
  use(promise);
  return <div>Content</div>;
}

const transformHiddenInstanceProps = ({ props }: { props: Props }) => ({
  ...props,
  "data-is-hidden": true,
});

test("without transformHiddenInstanceProps it hides instances in JSON output", async () => {
  let resolvePromise: () => void;
  const pendingPromise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });

  const renderer = createRoot();
  await renderWithAct(
    renderer,
    <Suspense fallback={<div>Fallback</div>}>
      <AsyncStatus promise={Promise.resolve()} />
    </Suspense>,
  );

  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        Content
      </div>
    </>
  `);

  await renderWithAct(
    renderer,
    <Suspense fallback={<div>Fallback</div>}>
      <AsyncStatus promise={pendingPromise} />
    </Suspense>,
  );

  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        Fallback
      </div>
    </>
  `);

  await act(() => {
    resolvePromise!();
  });
  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        Content
      </div>
    </>
  `);
});

test("transformHiddenInstanceProps keeps hidden instances in JSON output", async () => {
  let resolvePromise: () => void;
  const pendingPromise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });

  const renderer = createRoot({ transformHiddenInstanceProps });
  await renderWithAct(
    renderer,
    <Suspense fallback={<div>Fallback</div>}>
      <AsyncStatus promise={Promise.resolve()} />
    </Suspense>,
  );

  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        Content
      </div>
    </>
  `);

  await renderWithAct(
    renderer,
    <Suspense fallback={<div>Fallback</div>}>
      <AsyncStatus promise={pendingPromise} />
    </Suspense>,
  );

  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div
        data-is-hidden={true}
      >
        Content
      </div>
      <div>
        Fallback
      </div>
    </>
  `);

  await act(() => {
    resolvePromise!();
  });
  expect(renderer.container).toMatchInlineSnapshot(`
    <>
      <div>
        Content
      </div>
    </>
  `);
});

describe("default error handlers", () => {
  let consoleError: jest.SpiedFunction<typeof console.error>;

  beforeEach(() => {
    consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  test("log an error caught by an Error Boundary", async () => {
    const error = new Error("Test caught error");
    function Thrower(): never {
      throw error;
    }

    await renderWithAct(
      createRoot(),
      <ErrorBoundary fallback={null}>
        <Thrower />
      </ErrorBoundary>,
    );

    expect(consoleError).toHaveBeenCalledWith(
      "Caught error:",
      error,
      expect.objectContaining({ componentStack: expect.any(String) }),
    );
  });

  test("log an uncaught error outside act", () => {
    global.IS_REACT_ACT_ENVIRONMENT = false;
    const error = new Error("Test uncaught error");
    function Thrower(): never {
      throw error;
    }

    const root = createRoot();
    flushSync(() => {
      root.render(<Thrower />);
    });

    expect(consoleError).toHaveBeenCalledWith(
      "Uncaught error:",
      error,
      expect.objectContaining({ componentStack: expect.any(String) }),
    );
  });

  test("log an error that React recovers from", async () => {
    let shouldThrow = true;
    function ThrowsOnce() {
      if (shouldThrow) {
        shouldThrow = false;
        throw new Error("Test recoverable error");
      }

      return <div />;
    }

    await renderWithAct(createRoot(), <ThrowsOnce />);

    expect(consoleError).toHaveBeenCalledWith(
      "Recoverable error:",
      expect.any(Error),
      expect.objectContaining({ componentStack: expect.any(String) }),
    );
  });
});
