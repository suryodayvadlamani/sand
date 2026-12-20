import { connectDatabase, type Database } from '../client.js';

/** Runs one database task against DATABASE_URL and always closes the connection. */
export async function runDatabaseTask(task: (db: Database) => Promise<string>): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.');
  const { db, close } = connectDatabase({ url, maxConnections: 1 });
  try {
    process.stdout.write(`${await task(db)}\n`);
  } finally {
    await close();
  }
}
