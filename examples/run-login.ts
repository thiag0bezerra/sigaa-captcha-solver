import { run } from '../src/run.ts';
import { login } from './login.ts';

async function main(): Promise<void> {
  const username = process.env['EXAMPLE_USERNAME'];
  const password = process.env['EXAMPLE_PASSWORD'];
  if (!username || !password) {
    throw new Error('Defina EXAMPLE_USERNAME e EXAMPLE_PASSWORD ou copie .env.example para .env.');
  }
  const response = await login(username, password);
  if (!response.ok) {
    throw new Error('Credenciais de demonstração recusadas.');
  }
  process.stdout.write('Login de demonstração aceito.\n');
}

await run(main);
