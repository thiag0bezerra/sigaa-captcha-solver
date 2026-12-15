async function run(main: () => Promise<void>, failureMessage?: string): Promise<void> {
  try {
    await main();
  } catch (error: unknown) {
    const message = failureMessage ?? (Error.isError(error) ? error.message : 'Erro inesperado');
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}

export { run };
