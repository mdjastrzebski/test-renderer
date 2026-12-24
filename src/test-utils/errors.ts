export function getErrorClass(fn: () => void) {
  try {
    fn();
  } catch (error) {
    return error instanceof Error ? error.constructor : undefined;
  }

  return undefined;
}

export async function getRejectionClass(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error instanceof Error ? error.constructor : undefined;
  }

  return undefined;
}
