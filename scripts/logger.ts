export const logger = {
  info(message: string): void {
    // oxlint-disable-next-line no-console -- the logger is the only place in scripts that writes to the console
    console.log(message);
  },

  error(error: unknown): void {
    // oxlint-disable-next-line no-console -- the logger is the only place in scripts that writes to the console
    console.error(error);
  },
};
