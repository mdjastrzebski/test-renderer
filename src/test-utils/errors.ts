/** @internal The class of the error `fn` throws, or `undefined` if it doesn't throw. */
export function getErrorClass(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return (error as object).constructor;
  }

  return undefined;
}

/** @internal The class of the error `promise` rejects with, or `undefined` if it resolves. */
export async function getRejectionClass(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as object).constructor;
  }

  return undefined;
}
