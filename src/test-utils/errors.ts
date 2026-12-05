export function getErrorClass(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return (error as object).constructor;
  }

  return undefined;
}

export async function getRejectionClass(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as object).constructor;
  }

  return undefined;
}
