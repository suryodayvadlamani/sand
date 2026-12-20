import { seedQuestionBank } from '../seed/seed.js';
import { runDatabaseTask } from './run.js';

await runDatabaseTask(async (db) => `Seeded ${await seedQuestionBank(db)} questions`);
