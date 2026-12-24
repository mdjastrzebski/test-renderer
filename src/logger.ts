export const logger = {
  error(...args: unknown[]): void {
    // oxlint-disable-next-line no-console -- the logger is the only place in src that writes to the console
    console.error(...args);
  },
};
