/** Creates .env from .env.example with a fresh sign-in secret. Never replaces an existing file. */
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const example = readFileSync(new URL('.env.example', root), 'utf8');
const filled = example.replace(
  /^AUTH_SECRET=.*$/m,
  `AUTH_SECRET=${randomBytes(32).toString('hex')}`,
);
try {
  writeFileSync(new URL('.env', root), filled, { flag: 'wx', mode: 0o600 });
  console.log('Created .env');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('.env already exists, so it was left alone');
}
