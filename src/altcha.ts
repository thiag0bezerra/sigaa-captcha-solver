import { pbkdf2 } from 'node:crypto';
import { promisify } from 'node:util';

const CHALLENGE_URL = 'https://sigaa.ufpb.br/sigaa/gerarDesafioCaptcha';
const FETCH_TIMEOUT_MS = 10_000;
const DERIVATION_BUDGET_MS = 2000;
const MAX_DERIVATION_COST = 100_000;
const MAX_DERIVED_KEY_BYTES = 64;
const COUNTER_BYTES = 4;
const MAX_COUNTER = 4_294_967_295;

const DIGESTS = {
  'PBKDF2/SHA-256': 'sha256',
  'PBKDF2/SHA-384': 'sha384',
  'PBKDF2/SHA-512': 'sha512',
} as const;

type Algorithm = keyof typeof DIGESTS;

interface ChallengeParameters {
  readonly algorithm: Algorithm;
  readonly cost: number;
  readonly expiresAt: number;
  readonly keyLength: number;
  readonly keyPrefix: string;
  readonly nonce: string;
  readonly salt: string;
}

interface Challenge {
  readonly parameters: ChallengeParameters;
  readonly signature: string;
}

interface Solution {
  readonly counter: number;
  readonly derivedKey: string;
  readonly time: number;
}

type JsonObject = Readonly<Record<string, unknown>>;

const derive = promisify(pbkdf2);

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAlgorithm(value: string): value is Algorithm {
  return Object.hasOwn(DIGESTS, value);
}

function readString(source: JsonObject, key: string): string {
  const value = source[key];
  if (typeof value !== 'string') {
    throw new TypeError(`Campo "${key}" ausente ou não é string`);
  }
  return value;
}

function readPositiveInteger(source: JsonObject, key: string): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`Campo "${key}" ausente ou não é inteiro positivo`);
  }
  return value;
}

function readObject(source: JsonObject, key: string): JsonObject {
  const value = source[key];
  if (!isJsonObject(value)) {
    throw new TypeError(`Campo "${key}" ausente ou não é objeto`);
  }
  return value;
}

function parseParameters(source: JsonObject): ChallengeParameters {
  const algorithm = readString(source, 'algorithm');
  if (!isAlgorithm(algorithm)) {
    throw new TypeError(`Algoritmo não suportado: ${algorithm}`);
  }
  return {
    algorithm,
    cost: readPositiveInteger(source, 'cost'),
    expiresAt: readPositiveInteger(source, 'expiresAt'),
    keyLength: readPositiveInteger(source, 'keyLength'),
    keyPrefix: readString(source, 'keyPrefix'),
    nonce: readString(source, 'nonce'),
    salt: readString(source, 'salt'),
  };
}

function parseChallenge(value: unknown): Challenge {
  if (!isJsonObject(value)) {
    throw new TypeError('Desafio não é um objeto');
  }
  return {
    parameters: parseParameters(readObject(value, 'parameters')),
    signature: readString(value, 'signature'),
  };
}

async function fetchChallenge(url: string = CHALLENGE_URL): Promise<Challenge> {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Desafio HTTP ${String(response.status)}`);
  }
  return parseChallenge(await response.json());
}

async function deriveKeyHex(parameters: ChallengeParameters, counter: number): Promise<string> {
  const nonce = Buffer.from(parameters.nonce, 'hex');
  const password = Buffer.alloc(nonce.length + COUNTER_BYTES);
  nonce.copy(password);
  password.writeUInt32BE(counter, nonce.length);
  const key = await derive(
    password,
    Buffer.from(parameters.salt, 'hex'),
    parameters.cost,
    parameters.keyLength,
    DIGESTS[parameters.algorithm],
  );
  return key.toString('hex');
}

function assertDerivationLimits({ cost, keyLength }: ChallengeParameters): void {
  if (cost > MAX_DERIVATION_COST || keyLength > MAX_DERIVED_KEY_BYTES) {
    throw new RangeError('Parâmetros excedem os limites locais de processamento');
  }
}

async function solveChallenge(challenge: Challenge): Promise<Solution> {
  assertDerivationLimits(challenge.parameters);
  const prefix = challenge.parameters.keyPrefix.toLowerCase();
  const start = performance.now();
  for (let counter = 0; counter <= MAX_COUNTER; counter += 1) {
    if (performance.now() - start >= DERIVATION_BUDGET_MS) {
      throw new Error('Prazo de processamento excedido');
    }
    const derivedKey = await deriveKeyHex(challenge.parameters, counter);
    if (derivedKey.startsWith(prefix)) {
      return { counter, derivedKey, time: Math.round(performance.now() - start) };
    }
  }
  throw new RangeError('Nenhum contador satisfaz o keyPrefix');
}

function encodePayload(challenge: Challenge, solution: Solution): string {
  return Buffer.from(JSON.stringify({ challenge, solution })).toString('base64');
}

export {
  CHALLENGE_URL,
  encodePayload,
  fetchChallenge,
  parseChallenge,
  solveChallenge,
  type Algorithm,
  type Challenge,
  type ChallengeParameters,
  type Solution,
};
