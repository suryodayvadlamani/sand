/**
 * Postgres and Redis for local work without Docker. Data is kept in .local/.
 * Run `pnpm infra:local` and leave it open; Ctrl+C stops both.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';

const { RedisMemoryServer } = createRequire(import.meta.url)('redis-memory-server');
const DATABASE = 'sanvad';

export async function startInfra({ directory, postgresPort, redisPort, persistent }) {
  mkdirSync(directory, { recursive: true });
  const postgres = new EmbeddedPostgres({
    databaseDir: `${directory}/postgres`,
    user: 'sanvad',
    password: 'sanvad',
    port: postgresPort,
    persistent,
    // Same collation as the Docker image, so sorting behaves identically.
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => undefined,
  });
  const isNew = !existsSync(`${directory}/postgres/PG_VERSION`);
  if (isNew) await postgres.initialise();
  await postgres.start();
  if (isNew) await postgres.createDatabase(DATABASE);

  // The first run compiles Redis from source, which takes a minute or two.
  const redis = new RedisMemoryServer({ instance: { port: redisPort, ip: '127.0.0.1' } });
  const port = await redis.getPort();
  return {
    databaseUrl: `postgres://sanvad:sanvad@127.0.0.1:${postgresPort}/${DATABASE}`,
    redisUrl: `redis://127.0.0.1:${port}`,
    stop: async () => {
      await redis.stop();
      await postgres.stop();
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const directory = fileURLToPath(new URL('../.local', import.meta.url));
  const infra = await startInfra({
    directory,
    postgresPort: 5433,
    redisPort: 6380,
    persistent: true,
  });
  console.log(`Postgres ${infra.databaseUrl}\nRedis    ${infra.redisUrl}\nPress Ctrl+C to stop.`);
  const keepOpen = setInterval(() => undefined, 60_000);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      clearInterval(keepOpen);
      void infra.stop().then(() => process.exit(0));
    });
  }
}
