import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Database } from './client.js';

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

export const runMigrations = (db: Database): Promise<void> => migrate(db, { migrationsFolder });
