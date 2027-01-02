import { Inject, Injectable } from '@nestjs/common';
import { schema, type Database } from '@sanvad/db';
import { DATABASE } from '@sanvad/server';
import { and, desc, eq, isNotNull } from 'drizzle-orm';

const { planTasks, practiceAttempts, questions, targetRoles, users } = schema;

/** Dated things someone has done. Every query filters by the person's user id. */
@Injectable()
export class ProgressRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async joinedAt(userId: string): Promise<Date | undefined> {
    const [row] = await this.db
      .select({ at: users.createdAt })
      .from(users)
      .where(eq(users.id, userId));
    return row?.at;
  }

  async doneTasks(userId: string) {
    const rows = await this.db
      .select({
        at: planTasks.doneAt,
        text: planTasks.text,
        role: { id: targetRoles.id, title: targetRoles.title },
      })
      .from(planTasks)
      .innerJoin(targetRoles, eq(targetRoles.id, planTasks.roleId))
      .where(and(eq(planTasks.userId, userId), isNotNull(planTasks.doneAt)));
    return rows.flatMap(({ at, ...row }) => (at ? { at, ...row } : []));
  }

  async scoredAnswers(userId: string, limit: number) {
    const rows = await this.db
      .select({
        at: practiceAttempts.createdAt,
        attemptId: practiceAttempts.id,
        question: questions.prompt,
        overall: practiceAttempts.overall,
      })
      .from(practiceAttempts)
      .innerJoin(questions, eq(questions.id, practiceAttempts.questionId))
      .where(and(eq(practiceAttempts.userId, userId), eq(practiceAttempts.status, 'evaluated')))
      .orderBy(desc(practiceAttempts.createdAt))
      .limit(limit);
    return rows.flatMap(({ overall, ...row }) => (overall === null ? [] : { overall, ...row }));
  }
}
