/**
 * Runs a command with throwaway Postgres and Redis. CI sets DATABASE_URL and
 * REDIS_URL to its own containers, in which case those are used instead.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startInfra } from './local-infra.mjs';

const [command, ...args] = process.argv.slice(2);
const run = (env) =>
  new Promise((resolve) => {
    spawn(command, args, { stdio: 'inherit', env: { ...process.env, ...env } }).on('exit', (code) =>
      resolve(code ?? 1),
    );
  });

if (process.env.DATABASE_URL && process.env.REDIS_URL) {
  process.exit(await run({}));
}
const directory = mkdtempSync(join(tmpdir(), 'sanvad-test-'));
const infra = await startInfra({
  directory,
  postgresPort: 54_331,
  redisPort: 63_801,
  persistent: false,
});
try {
  process.exitCode = await run({ DATABASE_URL: infra.databaseUrl, REDIS_URL: infra.redisUrl });
} finally {
  await infra.stop();
  rmSync(directory, { recursive: true, force: true });
}
process.exit();
