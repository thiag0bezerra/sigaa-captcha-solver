function describeError(error: unknown): string {
  return Error.isError(error) ? error.message : String(error);
}

async function run(main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (error: unknown) {
    process.stderr.write(`${describeError(error)}\n`);
    process.exitCode = 1;
  }
}

export { run };
