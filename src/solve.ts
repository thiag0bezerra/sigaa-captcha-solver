import { encodePayload, fetchChallenge, solveChallenge } from './altcha.ts';
import { run } from './run.ts';

async function main(): Promise<void> {
  const challenge = await fetchChallenge();
  const solution = await solveChallenge(challenge);
  process.stderr.write(`contador=${String(solution.counter)} tempo=${String(solution.time)}ms\n`);
  process.stdout.write(`${encodePayload(challenge, solution)}\n`);
}

await run(main);
