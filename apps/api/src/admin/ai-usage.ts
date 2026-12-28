import { Inject, Injectable } from '@nestjs/common';
import type { AiUsage, AiUserUsage, AiUserUsageQuery } from '@sanvad/contracts';
import { schema, type Database } from '@sanvad/db';
import { DATABASE } from '@sanvad/server';
import { and, countDistinct, desc, eq, gte, sql } from 'drizzle-orm';
import { allTokens, total, TokenUsage } from '../usage/token-usage.js';

const { llmCalls, practiceAttempts } = schema;

/** Cost per answer and per active user, read from the call log. */
@Injectable()
export class AiUsageQueryService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(TokenUsage) private readonly tokenUsage: TokenUsage,
  ) {}

  async summarize(days: number): Promise<AiUsage> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1_000);
    const inPeriod = gte(llmCalls.createdAt, since);
    const [rows, [people], evaluatedAnswers] = await Promise.all([
      this.db
        .select({
          callType: llmCalls.callType,
          model: llmCalls.model,
          calls: sql<number>`count(*)::int`,
          failures: sql<number>`(count(*) filter (where ${llmCalls.status} in ('failed', 'invalid_output')))::int`,
          refusals: sql<number>`(count(*) filter (where ${llmCalls.status} = 'refused'))::int`,
          inputTokens: total(sql`${llmCalls.inputTokens} + ${llmCalls.cacheWriteTokens}`),
          cachedInputTokens: total(llmCalls.cacheReadTokens),
          outputTokens: total(llmCalls.outputTokens),
          totalTokens: total(allTokens),
          costMicroUsd: total(llmCalls.costMicroUsd),
          averageLatencyMs: sql<number>`avg(${llmCalls.latencyMs})::int`,
        })
        .from(llmCalls)
        .where(inPeriod)
        .groupBy(llmCalls.callType, llmCalls.model)
        .orderBy(desc(sql`sum(${llmCalls.costMicroUsd})`)),
      this.db
        .select({ active: countDistinct(llmCalls.userId) })
        .from(llmCalls)
        .where(inPeriod),
      this.db.$count(
        practiceAttempts,
        and(eq(practiceAttempts.status, 'evaluated'), gte(practiceAttempts.createdAt, since)),
      ),
    ]);
    return {
      days,
      rows,
      evaluatedAnswers,
      activeUsers: people?.active ?? 0,
      totalCostMicroUsd: rows.reduce((sum, row) => sum + row.costMicroUsd, 0),
    };
  }

  /** Every person's tokens and cost per UTC day, week (from Monday) or month. */
  async byUser(query: AiUserUsageQuery, now = new Date()): Promise<AiUserUsage> {
    const { period, periods } = query;
    return { period, periods, ...(await this.tokenUsage.byPeriod(query, now)) };
  }
}
