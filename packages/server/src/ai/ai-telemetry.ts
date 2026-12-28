import { Inject, Injectable } from '@nestjs/common';
import { metrics, type Span } from '@opentelemetry/api';
import { totalTokens } from '@sanvad/ai';
import { schema, type Database } from '@sanvad/db';
import type { Owner } from '../credits/credits.service.js';
import { DATABASE } from '../platform/tokens.js';

export type CallRecord = Omit<
  typeof schema.llmCalls.$inferInsert,
  'id' | 'createdAt' | 'userId' | 'orgId'
>;

const meter = metrics.getMeter('sanvad.ai');
const calls = meter.createCounter('sanvad.ai.calls', { description: 'Model calls by outcome' });
const tokens = meter.createCounter('sanvad.ai.tokens', { description: 'Tokens by kind' });
const cost = meter.createCounter('sanvad.ai.cost', {
  unit: '{micro_usd}',
  description: 'Model spend',
});
/** The SDK's default buckets stop at 10 seconds, which is too short for model calls. */
const advice = {
  explicitBucketBoundaries: [
    250, 500, 1_000, 2_000, 3_000, 5_000, 7_500, 10_000, 15_000, 20_000, 30_000, 60_000,
  ],
};
const latency = meter.createHistogram('sanvad.ai.duration', { unit: 'ms', advice });
const firstToken = meter.createHistogram('sanvad.ai.time_to_first_token', { unit: 'ms', advice });

/** Records each model call in three places: the database, metrics and the trace. */
@Injectable()
export class AiTelemetry {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async record(owner: Owner, call: CallRecord, span: Span): Promise<void> {
    const labels = { call_type: call.callType, model: call.model };
    calls.add(1, { ...labels, status: call.status });
    cost.add(call.costMicroUsd, labels);
    tokens.add(call.inputTokens, { ...labels, kind: 'input' });
    tokens.add(call.cacheReadTokens, { ...labels, kind: 'cache_read' });
    tokens.add(call.cacheWriteTokens, { ...labels, kind: 'cache_write' });
    tokens.add(call.outputTokens, { ...labels, kind: 'output' });
    latency.record(call.latencyMs, labels);
    if (typeof call.timeToFirstTokenMs === 'number')
      firstToken.record(call.timeToFirstTokenMs, labels);

    span.setAttributes({
      'gen_ai.request.model': call.model,
      'gen_ai.usage.input_tokens': call.inputTokens,
      'gen_ai.usage.output_tokens': call.outputTokens,
      'sanvad.ai.call_type': call.callType,
      'sanvad.ai.prompt_version': call.promptVersion,
      'sanvad.ai.cache_read_tokens': call.cacheReadTokens,
      'sanvad.ai.cache_write_tokens': call.cacheWriteTokens,
      'sanvad.ai.total_tokens': totalTokens(call),
      'sanvad.ai.cost_micro_usd': call.costMicroUsd,
      'sanvad.ai.status': call.status,
    });
    await this.db.insert(schema.llmCalls).values({ ...owner, ...call });
  }
}
