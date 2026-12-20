import { runMigrations } from '../migrate.js';
import { runDatabaseTask } from './run.js';

await runDatabaseTask(async (db) => {
  await runMigrations(db);
  return 'Migrations applied';
});
