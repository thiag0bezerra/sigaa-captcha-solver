/**
 * ALTCHA solver — PBKDF2/SHA-256, formato altcha@3.5.0
 *
 * Protocolo (extraído de altcha.umd.min.js servido pelo SIGAA):
 *   password  = nonce_bytes(16) ++ uint32_be(counter)
 *   PBKDF2(password, salt_bytes, cost=5000, keyLen=32, sha256)
 *   deve começar com keyPrefix="00" em hex
 *
 *   payload = btoa(JSON.stringify({
 *     algorithm, challenge: keyPrefix, number: counter,
 *     salt: nonce,   ← nonce, não o salt do PBKDF2
 *     signature, took
 *   }))
 *
 * Validação server-side confirmada (2026-12-15):
 *   - HMAC inválido  → 302 imediato
 *   - PoW errado     → 302 imediato
 *   - PoW correto + creds erradas → 200 "Verificação de segurança não confirmada"
 */

import crypto from 'crypto';
import https from 'https';

const CHALLENGE_URL = 'https://sigaa.ufpb.br/sigaa/gerarDesafioCaptcha';

// ─── HTTP ────────────────────────────────────────────────────────────────────

function httpGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: { 'User-Agent': 'sigaa-solver/1.0', Accept: 'application/json' },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString(),
      }));
    }).on('error', reject);
  });
}

export function httpPost(url, fields, extraHeaders = {}) {
  const body = new URLSearchParams(fields).toString();
  const parsed = new URL(url);
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: {
        'User-Agent': 'sigaa-solver/1.0',
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
        ...extraHeaders,
      },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString(),
      }));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ─── ALTCHA ──────────────────────────────────────────────────────────────────

/** GET /sigaa/gerarDesafioCaptcha → { parameters, signature } */
export async function fetchChallenge() {
  const r = await httpGet(CHALLENGE_URL);
  if (r.status !== 200) throw new Error(`challenge HTTP ${r.status}: ${r.body}`);
  return JSON.parse(r.body);
}

/**
 * Encontra o counter tal que:
 *   PBKDF2(nonce_bytes ++ uint32_be(counter), salt_bytes, cost, keyLen, sha256)
 *   começa com keyPrefix em hex.
 *
 * Retorna o objeto solução pronto para encodePayload().
 */
export async function solve(challenge) {
  const { parameters, signature } = challenge;
  const { algorithm, cost, keyLength, keyPrefix, nonce, salt } = parameters;

  if (!algorithm.startsWith('PBKDF2/'))
    throw new Error(`Algoritmo não suportado: ${algorithm}`);

  const digest   = algorithm.split('/')[1].toLowerCase().replace('-', ''); // sha256
  const nonceBuf = Buffer.from(nonce, 'hex');
  const saltBuf  = Buffer.from(salt,  'hex');
  const prefix   = keyPrefix.toLowerCase();

  // Buffer reutilizável: nonce(16B) + counter(4B big-endian)
  const password = Buffer.alloc(nonceBuf.length + 4);
  nonceBuf.copy(password, 0);

  const t0 = Date.now();
  let counter = 0;

  while (true) {
    password.writeUInt32BE(counter, nonceBuf.length);

    const dk = await new Promise((ok, fail) =>
      crypto.pbkdf2(password, saltBuf, cost, keyLength, digest,
        (err, key) => (err ? fail(err) : ok(key)))
    );

    if (dk.toString('hex').startsWith(prefix)) {
      return {
        algorithm,
        challenge: keyPrefix,  // altcha chama de "challenge" mas é o keyPrefix
        number: counter,
        salt: nonce,           // altcha chama de "salt" mas é o nonce
        signature,
        took: Date.now() - t0,
      };
    }
    counter++;
  }
}

/** Codifica a solução como base64(JSON) para o campo `altcha` do formulário. */
export function encodePayload(solution) {
  return Buffer.from(JSON.stringify(solution)).toString('base64');
}

// ─── CLI (node src/altcha.js) ────────────────────────────────────────────────

if (decodeURIComponent(new URL(import.meta.url).pathname) === process.argv[1]) {
  const challenge = await fetchChallenge();
  process.stderr.write(`challenge: ${JSON.stringify(challenge)}\n`);
  const solution = await solve(challenge);
  process.stderr.write(`solved in ${solution.took}ms (counter=${solution.number})\n`);
  process.stdout.write(encodePayload(solution) + '\n');
}
