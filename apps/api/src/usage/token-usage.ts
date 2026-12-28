import { Inject, Injectable } from '@nestjs/common';
import { MAX_USER_USAGE_ROWS, type AiUserUsage } from '@sanvad/contracts';
import { schema, type Database } from '@sanvad/db';
import { usagePeriodStart, type UsagePeriod } from '@sanvad/domain';
import { DATABASE } from '@sanvad/server';
import { and, desc, eq, gte, sql } from 'drizzle-orm';

const { llmCalls } = schema;

export const total = (column: Parameters<typeof sql>[1]) =>
  sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);

export const allTokens = sql`${llmCalls.inputTokens} + ${llmCalls.cacheReadTokens} + ${llmCalls.cacheWriteTokens} + ${llmCalls.outputTokens}`;

/**
 * Written into the SQL as a literal, not a parameter, so that the same
 * expression can appear in both the select and the group by.
 */
const TRUNCATE_TO: Record<UsagePeriod, ReturnType<typeof sql.raw>> = {
  day: sql.raw(`'day'`),
  week: sql.raw(`'week'`),
  month: sql.raw(`'month'`),
};
const periodStart = (period: UsagePeriod) =>
  sql<string>`to_char(date_trunc(${TRUNCATE_TO[period]}, ${llmCalls.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`;

export type TokenUsageQuery = { period: UsagePeriod; periods: number; userId?: string | undefined };

/**
 * Tokens and cost per person per UTC day, week (from Monday) or month, read
 * from the call log. Newest period first, then the heaviest use.
 */
@Injectable()
export class TokenUsage {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async byPeriod(
    { period, periods, userId }: TokenUsageQuery,
    now = new Date(),
  ): Promise<Omit<AiUserUsage, 'period' | 'periods'>> {
    const since = usagePeriodStart(period, periods, now);
    const start = periodStart(period);
    const totalTokens = total(allTokens);
    const rows = await this.db
      .select({
        userId: llmCalls.userId,
        periodStart: start,
        calls: sql<number>`count(*)::int`,
        inputTokens: total(sql`${llmCalls.inputTokens} + ${llmCalls.cacheWriteTokens}`),
        cachedInputTokens: total(llmCalls.cacheReadTokens),
        outputTokens: total(llmCalls.outputTokens),
        totalTokens,
        costMicroUsd: total(llmCalls.costMicroUsd),
      })
      .from(llmCalls)
      .where(and(gte(llmCalls.createdAt, since), userId ? eq(llmCalls.userId, userId) : undefined))
      .groupBy(llmCalls.userId, start)
      .orderBy(desc(start), desc(totalTokens), llmCalls.userId)
      .limit(MAX_USER_USAGE_ROWS + 1);
    return {
      since: since.toISOString(),
      rows: rows.slice(0, MAX_USER_USAGE_ROWS),
      truncated: rows.length > MAX_USER_USAGE_ROWS,
    };
  }
}
