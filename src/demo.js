/**
 * Demo não-headless: abre o SIGAA logon.jsf, resolve o ALTCHA via backend
 * e injeta a solução no widget — tudo visível no navegador.
 *
 * Uso:
 *   node src/demo.js                        # apenas demonstra o CAPTCHA resolvido
 *   node src/demo.js <login> <senha>        # resolve e faz login completo
 */

import { chromium } from 'playwright';
import { fetchChallenge, solve, encodePayload } from './altcha.js';

const LOGIN_URL = 'https://sigaa.ufpb.br/sigaa/logon.jsf';

const [login, senha] = process.argv.slice(2);

const browser = await chromium.launch({
  headless: false,
  slowMo: 60,  // ms entre ações — torna o demo legível
});

const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
});
const page = await context.newPage();

// ── 1. Navegar para a página de login ────────────────────────────────────────
console.log('Abrindo SIGAA logon.jsf …');
await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded' });

// ── 2. Resolver o ALTCHA no backend (Node.js / crypto) ───────────────────────
console.log('Buscando desafio ALTCHA …');
const challenge = await fetchChallenge();
console.log(`  nonce=${challenge.parameters.nonce}`);
console.log(`  salt =${challenge.parameters.salt}`);
console.log('Resolvendo PBKDF2/SHA-256 …');

const solution = await solve(challenge);
const payload  = encodePayload(solution);

console.log(`  counter=${solution.number}  took=${solution.took}ms`);
console.log(`  payload=${payload.slice(0, 48)} …`);

// ── 3. Injetar a solução na altcha-widget ────────────────────────────────────
//
// A altcha-widget é um form-associated custom element com Shadow DOM.
// Ela usa ElementInternals.setFormValue() internamente, mas expõe
// o estado via atributo data-state no host element.
//
// Para injetar sem depender de internals privados, usamos três vias em cascata:
//   a) widget.verify(payload) — API pública do altcha v3+ (se disponível)
//   b) dispatchEvent("altcha-verify") — evento interno documentado
//   c) fallback: input hidden injetado no form + remoção do widget do form

console.log('Injetando solução na página …');

await page.evaluate((pl) => {
  const widget = document.querySelector('altcha-widget');

  // Via (a): método verify() exposto publicamente em altcha >= 3.4
  if (typeof widget.verify === 'function') {
    widget.verify(pl);
    return;
  }

  // Via (b): dispara evento interno que o widget escuta para aceitar solução externa
  widget.dispatchEvent(new CustomEvent('altcha-verify', {
    detail: { payload: pl },
    bubbles: false,
  }));

  // Via (c): garante que o campo altcha aparece no FormData independente do widget
  const form = widget.closest('form');
  let hidden = form.querySelector('input[name="altcha"][type="hidden"][data-injected]');
  if (!hidden) {
    hidden = document.createElement('input');
    hidden.type = 'hidden';
    hidden.name = 'altcha';
    hidden.setAttribute('data-injected', '1');
    form.appendChild(hidden);
  }
  hidden.value = pl;
}, payload);

// Pausa para o usuário ver a tela antes de prosseguir
await page.waitForTimeout(800);

// ── 4. Preencher credenciais (se fornecidas) e submeter ──────────────────────
if (login && senha) {
  console.log(`Preenchendo credenciais (${login}) …`);

  await page.fill('#form\\:login', login);
  await page.fill('#form\\:senha', senha);

  await page.waitForTimeout(400);

  console.log('Submetendo formulário …');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15_000 }),
    page.click('#form\\:entrar'),
  ]);

  const finalUrl = page.url();
  console.log('URL final:', finalUrl);

  if (finalUrl.includes('logon')) {
    // Ainda na página de login → erro de credencial ou captcha
    const msg = await page
      .locator('body')
      .evaluate(el =>
        el.innerText
          .replace(/\s+/g, ' ')
          .match(/Verifica[^.]+\./)?.[0] ?? '(sem mensagem)'
      );
    console.error('Login falhou:', msg);
  } else {
    console.log('Login realizado com sucesso!');
  }
} else {
  console.log('\nSem credenciais — demonstração encerrada com CAPTCHA resolvido.');
  console.log('Para fazer login: node src/demo.js <login> <senha>');
  // Manter o navegador aberto por 10s para o usuário inspecionar
  await page.waitForTimeout(10_000);
}

await browser.close();
