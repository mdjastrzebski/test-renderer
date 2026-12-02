# Migration from React Test Renderer

This library replaces the deprecated React Test Renderer. The main differences:

- **Host element focus**: Operates on host components by default, while React Test Renderer worked with a mix of host and composite components. Access the underlying fiber via `unstable_fiber` if needed.
- **Built on React Reconciler**: Uses React Reconciler to implement a custom renderer.
- **Exposed reconciler options**: Most React Reconciler configuration options are available through `RootOptions`.
- **Ref values instead of `createNodeMock`**: By default, refs to host elements receive their `TestInstance`, where React Test Renderer gave `null` unless you passed `createNodeMock`. Use the `createRefValue` root option to supply your own ref objects.

For most use cases, the migration is straightforward:

```tsx
// Before (React Test Renderer)
import TestRenderer from "react-test-renderer";
const tree = TestRenderer.create(<MyComponent />);

// After (Test Renderer)
import { createRoot } from "test-renderer";
const root = createRoot();
await act(async () => {
  root.render(<MyComponent />);
});
const tree = root.container;
```

## Mocking refs: `createNodeMock` → `createRefValue`

React Test Renderer's `createNodeMock(element)` is replaced by the `createRefValue(instance)` root option:

```tsx
// Before (React Test Renderer)
const tree = TestRenderer.create(<MyComponent />, {
  createNodeMock: (element) => (element.type === "input" ? { focus: jest.fn() } : null),
});

// After (Test Renderer)
const root = createRoot({
  // Return `undefined` instead of `null` for other hosts to keep the default `TestInstance` ref;
  // `null` matches React Test Renderer but breaks identity checks.
  createRefValue: (instance) => (instance.type === "input" ? { focus: jest.fn() } : null),
});
await act(async () => {
  root.render(<MyComponent />);
});
```

Differences to be aware of:

- **Argument**: the callback receives the host element's `TestInstance` (with `type`, `props`, and identity), not a `{ type, props }` object.
- **Default**: without the option, refs receive the `TestInstance` rather than `null`. Returning `undefined` from the callback also keeps the `TestInstance`; return `null` to get React Test Renderer's `null`.
- **Caching**: the callback runs at most once per host element, the first time a ref attaches or `instance.refValue` is read, and the result is reused for the element's lifetime. Return an object, `null`, or `undefined`; a primitive throws a `TypeError`.
- **Reading the value in tests**: use `instance.refValue` to get the object a ref received, for example `(element.refValue as MyFakeInput).focus`.
