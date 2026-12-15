import { chromium, type Page } from 'playwright';

import { encodePayload, fetchChallenge, solveChallenge } from '../src/altcha.ts';
import { run } from '../src/run.ts';

interface Credentials {
  readonly login: string;
  readonly password: string;
}

const LOGIN_URL = 'https://sigaa.ufpb.br/sigaa/logon.jsf';
const SLOW_MO_MS = 150;
const INSPECTION_MS = 15_000;
const VIEWPORT = { height: 800, width: 1280 } as const;

const CAPTCHA_REJECTED = 'Verificação de segurança não confirmada';
const CREDENTIALS_REJECTED = 'Usuário e/ou senha inválidos';

function reportMissingCredentials(): void {
  process.stderr.write('Defina SIGAA_LOGIN e SIGAA_SENHA (copie .env.example para .env).\n');
  process.exitCode = 1;
}

function replaceAltchaField(value: string): void {
  const form = document.querySelector('form#form');
  if (!(form instanceof HTMLFormElement)) {
    throw new TypeError('Formulário #form não encontrado');
  }
  form.noValidate = true;
  form.querySelector('input[name="altcha"]')?.remove();
  const field = document.createElement('input');
  field.type = 'hidden';
  field.name = 'altcha';
  field.value = value;
  form.append(field);
}

async function solveCaptcha(page: Page): Promise<void> {
  const challenge = await fetchChallenge();
  const solution = await solveChallenge(challenge);
  await page.evaluate(replaceAltchaField, encodePayload(challenge, solution));
  process.stdout.write(
    `CAPTCHA resolvido: contador=${String(solution.counter)} em ${String(solution.time)}ms\n`,
  );
}

async function submitCredentials(page: Page, credentials: Credentials): Promise<void> {
  await page.locator('[id="form:login"]').fill(credentials.login);
  await page.locator('[id="form:senha"]').fill(credentials.password);
  await Promise.all([
    page.waitForLoadState('domcontentloaded'),
    page.locator('[id="form:entrar"]').click(),
  ]);
}

async function describeOutcome(page: Page): Promise<string> {
  const text = (await page.locator('body').textContent()) ?? '';
  if (text.includes(CAPTCHA_REJECTED)) {
    return 'CAPTCHA recusado pelo servidor';
  }
  if (text.includes(CREDENTIALS_REJECTED)) {
    return 'CAPTCHA aceito; credenciais recusadas';
  }
  if ((await page.locator('[id="form:login"]').count()) === 0) {
    return 'CAPTCHA aceito; formulário de login não está mais na página';
  }
  return 'Resultado indeterminado';
}

async function openSession(credentials: Credentials): Promise<void> {
  await using browser = await chromium.launch({ headless: false, slowMo: SLOW_MO_MS });
  const page = await browser.newPage({ viewport: VIEWPORT });
  await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded' });
  await solveCaptcha(page);
  await submitCredentials(page, credentials);
  process.stdout.write(`${await describeOutcome(page)}\n`);
  await page.waitForTimeout(INSPECTION_MS);
}

async function main(): Promise<void> {
  const credentials: Credentials = {
    login: process.env['SIGAA_LOGIN'] ?? '',
    password: process.env['SIGAA_SENHA'] ?? '',
  };
  if (credentials.login === '' || credentials.password === '') {
    reportMissingCredentials();
    return;
  }
  await openSession(credentials);
}

await run(main, 'Falha ao executar o exemplo de login do SIGAA.');
