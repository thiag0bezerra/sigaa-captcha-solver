import { chromium, type Page } from 'playwright';

import { encodePayload, fetchChallenge, solveChallenge } from './altcha.ts';
import { run } from './run.ts';

const LOGIN_URL = 'https://sigaa.ufpb.br/sigaa/logon.jsf';
const SLOW_MO_MS = 150;
const INSPECTION_MS = 15_000;
const VIEWPORT = { height: 800, width: 1280 } as const;

const CAPTCHA_REJECTED = 'Verificação de segurança não confirmada';
const CREDENTIALS_REJECTED = 'Usuário e/ou senha inválidos';

function classify(pageText: string): string {
  if (pageText.includes(CAPTCHA_REJECTED)) {
    return 'CAPTCHA recusado pelo servidor';
  }
  if (pageText.includes(CREDENTIALS_REJECTED)) {
    return 'CAPTCHA aceito; credenciais recusadas';
  }
  return 'Resultado indeterminado';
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

async function injectPayload(page: Page, payload: string): Promise<void> {
  await page.evaluate(replaceAltchaField, payload);
}

async function submitCredentials(page: Page): Promise<void> {
  await page.locator('[id="form:login"]').fill(process.env['SIGAA_LOGIN'] ?? 'usuario_demo');
  await page.locator('[id="form:senha"]').fill(process.env['SIGAA_SENHA'] ?? 'senha_demo');
  await Promise.all([
    page.waitForLoadState('domcontentloaded'),
    page.locator('[id="form:entrar"]').click(),
  ]);
}

async function solveAndSubmit(page: Page): Promise<number> {
  const challenge = await fetchChallenge();
  const solution = await solveChallenge(challenge);
  await injectPayload(page, encodePayload(challenge, solution));
  await submitCredentials(page);
  return solution.counter;
}

async function main(): Promise<void> {
  await using browser = await chromium.launch({ headless: false, slowMo: SLOW_MO_MS });
  const page = await browser.newPage({ viewport: VIEWPORT });
  await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded' });
  const counter = await solveAndSubmit(page);
  const text = (await page.locator('body').textContent()) ?? '';
  process.stdout.write(`${classify(text)} (contador=${String(counter)})\n`);
  await page.waitForTimeout(INSPECTION_MS);
}

await run(main, 'Falha ao executar o demo do SIGAA.');
