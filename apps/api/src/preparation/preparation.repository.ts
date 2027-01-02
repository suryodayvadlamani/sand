import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateResume,
  Resume,
  TailoredResume,
  TailoredResumeContent,
  TargetRole,
} from '@sanvad/contracts';
import { schema, type Database, type DatabaseExecutor } from '@sanvad/db';
import { skillMatchPercent } from '@sanvad/domain';
import { DATABASE, type Owner } from '@sanvad/server';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';

const { planTasks, resumes, tailoredResumes, targetRoles } = schema;

type RoleRow = typeof targetRoles.$inferSelect;
type TaskRow = typeof planTasks.$inferSelect;

export type NewRole = Omit<
  typeof targetRoles.$inferInsert,
  'id' | 'userId' | 'orgId' | 'createdAt' | 'weekThemes'
> & {
  weeks: { focus: string; tasks: Pick<TaskRow, 'text' | 'topic'>[] }[];
};

const toResume = ({ id, title, text, createdAt }: typeof resumes.$inferSelect): Resume => ({
  id,
  title,
  text,
  createdAt: createdAt.toISOString(),
});

const toRole = (role: RoleRow, tasks: readonly TaskRow[]): TargetRole => ({
  id: role.id,
  title: role.title,
  company: role.company,
  summary: role.summary,
  jobDescription: role.jobDescription,
  interviewDate: role.interviewDate,
  requiredSkills: role.requiredSkills,
  niceToHave: role.niceToHave,
  matchPercent: skillMatchPercent(role.requiredSkills),
  rounds: role.rounds,
  plan: role.weekThemes.map((focus, index) => ({
    week: index + 1,
    focus,
    tasks: tasks
      .filter((task) => task.roleId === role.id && task.week === index + 1)
      .map(({ id, text, topic, doneAt }) => ({ id, text, topic, done: doneAt !== null })),
  })),
  simulated: role.simulated,
  createdAt: role.createdAt.toISOString(),
});

const toTailored = (
  row: typeof tailoredResumes.$inferSelect,
  role: TailoredResume['role'],
): TailoredResume => ({
  id: row.id,
  role: { id: role.id, title: role.title },
  basedOn: row.basedOn,
  text: row.text,
  summary: row.summary,
  changes: row.changes,
  gaps: row.gaps,
  checks: row.checks,
  simulated: row.simulated,
  createdAt: row.createdAt.toISOString(),
});

/** Resumes, roles and plan tasks. Every query filters by the person's user id. */
@Injectable()
export class PreparationRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async resumes(userId: string): Promise<Resume[]> {
    const rows = await this.db
      .select()
      .from(resumes)
      .where(eq(resumes.userId, userId))
      .orderBy(desc(resumes.createdAt));
    return rows.map(toResume);
  }

  async resume(userId: string, id: string): Promise<Resume | undefined> {
    const [row] = await this.db
      .select()
      .from(resumes)
      .where(and(eq(resumes.userId, userId), eq(resumes.id, id)));
    return row && toResume(row);
  }

  countResumes(userId: string): Promise<number> {
    return this.db.$count(resumes, eq(resumes.userId, userId));
  }

  async addResume({ userId, orgId }: Owner, input: CreateResume): Promise<Resume> {
    const [row] = await this.db
      .insert(resumes)
      .values({ userId, orgId, ...input })
      .returning();
    if (!row) throw new Error('Resume insert returned no row');
    return toResume(row);
  }

  async deleteResume(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(resumes)
      .where(and(eq(resumes.userId, userId), eq(resumes.id, id)))
      .returning({ id: resumes.id });
    return rows.length > 0;
  }

  async tailoredResumes(userId: string): Promise<TailoredResume[]> {
    const rows = await this.db
      .select({ tailored: tailoredResumes, role: targetRoles })
      .from(tailoredResumes)
      .innerJoin(targetRoles, eq(targetRoles.id, tailoredResumes.roleId))
      .where(eq(tailoredResumes.userId, userId))
      .orderBy(desc(tailoredResumes.createdAt));
    return rows.map(({ tailored, role }) => toTailored(tailored, role));
  }

  countTailored(userId: string, roleId: string): Promise<number> {
    return this.db.$count(
      tailoredResumes,
      and(eq(tailoredResumes.userId, userId), eq(tailoredResumes.roleId, roleId)),
    );
  }

  /** Returns undefined when the role was deleted while the resume was being written. */
  async addTailored(
    { userId, orgId }: Owner,
    role: TailoredResume['role'],
    content: TailoredResumeContent & { basedOn: string; simulated: boolean },
  ): Promise<TailoredResume | undefined> {
    return this.db.transaction(async (tx) => {
      if (!(await this.lockRole(tx, userId, role.id))) return undefined;
      const [row] = await tx
        .insert(tailoredResumes)
        .values({ userId, orgId, roleId: role.id, ...content })
        .returning();
      if (!row) throw new Error('Tailored resume insert returned no row');
      return toTailored(row, role);
    });
  }

  async deleteTailored(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(tailoredResumes)
      .where(and(eq(tailoredResumes.userId, userId), eq(tailoredResumes.id, id)))
      .returning({ id: tailoredResumes.id });
    return rows.length > 0;
  }

  async roles(userId: string): Promise<TargetRole[]> {
    const rows = await this.db
      .select()
      .from(targetRoles)
      .where(eq(targetRoles.userId, userId))
      .orderBy(desc(targetRoles.createdAt));
    return this.withTasks(userId, rows);
  }

  async role(userId: string, id: string): Promise<TargetRole | undefined> {
    const rows = await this.db
      .select()
      .from(targetRoles)
      .where(and(eq(targetRoles.userId, userId), eq(targetRoles.id, id)));
    return (await this.withTasks(userId, rows))[0];
  }

  countRoles(userId: string): Promise<number> {
    return this.db.$count(targetRoles, eq(targetRoles.userId, userId));
  }

  /** Saves a role and its whole plan together, or neither. */
  async addRole({ userId, orgId }: Owner, { weeks, ...role }: NewRole): Promise<TargetRole> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(targetRoles)
        .values({ userId, orgId, ...role, weekThemes: weeks.map(({ focus }) => focus) })
        .returning();
      if (!row) throw new Error('Role insert returned no row');
      const values = weeks.flatMap(({ tasks }, index) =>
        tasks.map((task, position) => ({
          ...task,
          userId,
          orgId,
          roleId: row.id,
          week: index + 1,
          position,
        })),
      );
      const tasks = values.length ? await tx.insert(planTasks).values(values).returning() : [];
      return toRole(row, tasks);
    });
  }

  /** Holds a role until the transaction ends, so nothing new can be attached to it. */
  async lockRole(tx: DatabaseExecutor, userId: string, id: string): Promise<boolean> {
    const rows = await tx
      .select({ id: targetRoles.id })
      .from(targetRoles)
      .where(and(eq(targetRoles.userId, userId), eq(targetRoles.id, id)))
      .for('update');
    return rows.length > 0;
  }

  async deleteRole(tx: DatabaseExecutor, userId: string, id: string): Promise<void> {
    await tx.delete(targetRoles).where(and(eq(targetRoles.userId, userId), eq(targetRoles.id, id)));
  }

  /** Keeps the first completion time when a task is marked done twice. */
  async setTaskDone(
    userId: string,
    { roleId, taskId, done }: { roleId: string; taskId: string; done: boolean },
  ): Promise<boolean> {
    const rows = await this.db
      .update(planTasks)
      .set({ doneAt: done ? sql`coalesce(${planTasks.doneAt}, now())` : null })
      .where(
        and(eq(planTasks.userId, userId), eq(planTasks.roleId, roleId), eq(planTasks.id, taskId)),
      )
      .returning({ id: planTasks.id });
    return rows.length > 0;
  }

  private async withTasks(userId: string, rows: RoleRow[]): Promise<TargetRole[]> {
    if (rows.length === 0) return [];
    const ids = rows.map(({ id }) => id);
    const tasks = await this.db
      .select()
      .from(planTasks)
      .where(and(eq(planTasks.userId, userId), inArray(planTasks.roleId, ids)))
      .orderBy(asc(planTasks.week), asc(planTasks.position));
    return rows.map((row) => toRole(row, tasks));
  }
}
