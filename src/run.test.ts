import assert from 'node:assert/strict';
import { test } from 'node:test';

import { run } from './run.ts';

await test('emite apenas a mensagem pública ao falhar', async (context) => {
  const previousExitCode = process.exitCode;
  const hasWrittenToStderr = context.mock.method(process.stderr, 'write', () => true);
  context.after(() => {
    process.exitCode = previousExitCode;
  });

  await run(() => Promise.reject(new Error('senha-ficticia')), 'Falha ao executar o demo.');

  assert.equal(process.exitCode, 1);
  assert.equal(hasWrittenToStderr.mock.callCount(), 1);
  assert.deepEqual(hasWrittenToStderr.mock.calls[0]?.arguments, ['Falha ao executar o demo.\n']);
});
