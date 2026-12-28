import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  myUsageQuerySchema,
  myUsageRowSchema,
  type MyUsage,
  type MyUsageQuery,
} from '@sanvad/contracts';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { TokenUsage } from './token-usage.js';

@Controller('v1')
export class UsageController {
  constructor(@Inject(TokenUsage) private readonly usage: TokenUsage) {}

  /** The signed-in person's own usage. The user id comes only from the session. */
  @Get('usage')
  async myUsage(
    @CurrentPrincipal() { userId }: Principal,
    @Query(new ZodPipe(myUsageQuerySchema)) { period, periods }: MyUsageQuery,
  ): Promise<MyUsage> {
    const { since, rows } = await this.usage.byPeriod({ period, periods, userId });
    // Rows hold only this person's calls; drop the id so the response matches the schema.
    const own = rows.map((row) => myUsageRowSchema.parse(row));
    const sum = (pick: (row: (typeof own)[number]) => number) =>
      own.reduce((value, row) => value + pick(row), 0);
    return {
      period,
      periods,
      since,
      rows: own,
      totals: {
        calls: sum((row) => row.calls),
        inputTokens: sum((row) => row.inputTokens),
        cachedInputTokens: sum((row) => row.cachedInputTokens),
        outputTokens: sum((row) => row.outputTokens),
        totalTokens: sum((row) => row.totalTokens),
        costMicroUsd: sum((row) => row.costMicroUsd),
      },
    };
  }
}
