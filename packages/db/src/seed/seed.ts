import { sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { questions } from '../schema/index.js';
import { QUESTION_BANK } from './question-bank.js';

/** Inserts or updates the question bank. Safe to run repeatedly. */
export async function seedQuestionBank(db: Database): Promise<number> {
  await db
    .insert(questions)
    .values([...QUESTION_BANK])
    .onConflictDoUpdate({
      target: questions.slug,
      set: {
        prompt: sql`excluded.prompt`,
        competency: sql`excluded.competency`,
        difficulty: sql`excluded.difficulty`,
        hint: sql`excluded.hint`,
        lookFor: sql`excluded.look_for`,
      },
    });
  return QUESTION_BANK.length;
}
