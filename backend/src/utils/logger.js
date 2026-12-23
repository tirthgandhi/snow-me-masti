export const logger = {
  info(message, context) {
    console.info(message, context ?? "");
  },
  error(message, error) {
    const details = error instanceof Error
      ? {
          name: error.name,
          code: "code" in error ? error.code : undefined,
        }
      : undefined;

    console.error(message, details ?? "Unknown error");
  },
};
