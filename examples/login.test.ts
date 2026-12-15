import assert from 'node:assert/strict';
import { test } from 'node:test';

import { login } from './login.ts';

await test('aceita as credenciais fictícias', async () => {
  const response = await login('usuario_demo', 'senha_demo');
  assert.equal(response.ok, true);
});

await test('recusa uma senha incorreta', async () => {
  const response = await login('usuario_demo', 'senha_incorreta');
  assert.equal(response.ok, false);
});
