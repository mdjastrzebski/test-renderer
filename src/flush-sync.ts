import { TestReconciler } from "./reconciler";

/**
 * Run `fn` and synchronously render and commit the updates it schedules, on every test-renderer
 * root, before returning `fn`'s result. Works inside `act()`: the updates are committed when
 * `flushSync` returns, not when `act()` ends.
 *
 * Called while React is rendering or committing (for example from a ref callback or a layout
 * effect), it cannot flush. Like ReactDOM's `flushSync`, it then logs an error and the updates are
 * committed after the current commit.
 */
export function flushSync<R>(fn: () => R): R {
  const result = TestReconciler.flushSyncFromReconciler(fn);
  if (TestReconciler.isAlreadyRendering()) {
    console.error(
      "flushSync was called from inside a lifecycle method. React cannot flush when React is already rendering. Consider moving this call to a scheduler task or micro task.",
    );
  }

  return result;
}
