import { logger } from "./logger";
import { TestReconciler } from "./reconciler";

/**
 * Runs `fn`, then synchronously renders and commits the updates it scheduled, on every
 * test-renderer root, before returning `fn`'s result. Works inside `act()`: the updates are
 * committed when `flushSync` returns, not when `act()` ends.
 *
 * Called while React is rendering or committing (for example from a ref callback or a layout
 * effect), it cannot flush. Like `flushSync` from `react-dom`, it then logs an error (outside
 * production builds) and the
 * updates are committed after the current commit.
 */
export function flushSync<R>(fn: () => R): R {
  try {
    return TestReconciler.flushSyncFromReconciler(fn);
  } finally {
    if (process.env.NODE_ENV !== "production" && TestReconciler.isAlreadyRendering()) {
      logger.error(
        "flushSync was called from inside a lifecycle method. React cannot flush when React is already rendering. Consider moving this call to a scheduler task or micro task.",
      );
    }
  }
}
