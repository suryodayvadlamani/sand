import { Inject, Injectable } from '@nestjs/common';
import type { Span } from '@opentelemetry/api';
import {
  AI_TASKS,
  worstCaseCostMicroUsd,
  type ModelSettings,
  type StructuredRequest,
  type TokenUsage,
} from '@sanvad/ai';
import { performance } from 'node:perf_hooks';
import type { BaseConfig } from '../config/config.js';
import type { Owner } from '../credits/credits.service.js';
import { AppError } from '../errors/app-error.js';
import type { Logger } from '../logging/logger.js';
import { CONFIG, LOGGER } from '../platform/tokens.js';
import { RateLimiter } from '../rate-limit/rate-limiter.js';
import { withSpan } from '../telemetry/tracing.js';
import { AiBudget, type BudgetHold } from './ai-budget.js';
import { AiTelemetry, type CallRecord } from './ai-telemetry.js';
import { LLM_CLIENT, type LlmClient, type LlmCompletion } from './llm-client.js';

export type AiCallContext = {
  owner: Owner;
  subjectId?: string;
  onText?: (snapshot: string) => void;
};
export type AiResult<Output> = {
  output: Output;
  costMicroUsd: number;
  latencyMs: number;
  simulated: boolean;
};

/** Permission to make one model call, with its worst-case cost already held. */
export type AiTicket = { owner: Owner; settings: ModelSettings; hold: BudgetHold };

type Timing = { latencyMs: number; timeToFirstTokenMs: number | null };

const NO_USAGE: TokenUsage = {
  inputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 0,
};
const UNAVAILABLE =
  'We could not finish the feedback. You have not been charged; please try again.';

/**
 * The one way to reach a model. Rate limits, spend ceilings and the call log are
 * applied here, so no feature can skip them.
 */
@Injectable()
export class AiService {
  constructor(
    @Inject(LLM_CLIENT) private readonly client: LlmClient,
    @Inject(CONFIG) private readonly config: BaseConfig,
    @Inject(RateLimiter) private readonly rateLimiter: RateLimiter,
    @Inject(AiBudget) private readonly budget: AiBudget,
    @Inject(AiTelemetry) private readonly telemetry: AiTelemetry,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /** Checks limits before any work starts. Throws an AppError when the call is not allowed. */
  async admit(request: StructuredRequest<unknown>, owner: Owner): Promise<AiTicket> {
    const { callType } = request;
    assertFromRegistry(request);
    // The task's registry entry, with any AI_<TASK>_* override applied at startup.
    const settings = this.config.ai.models[callType];
    await this.rateLimiter.consume(
      { name: `ai:${callType}`, max: this.config.ai.callsPerMinute, windowSeconds: 60 },
      owner.userId,
    );
    const promptChars =
      request.instructions.length + request.stableContext.length + request.input.length;
    const hold = await this.budget.hold(owner.userId, worstCaseCostMicroUsd(settings, promptChars));
    return { owner, settings, hold };
  }

  async run<Output>(
    request: StructuredRequest<Output>,
    ticket: AiTicket,
    context: Omit<AiCallContext, 'owner'>,
  ): Promise<AiResult<Output>> {
    return withSpan(`ai ${request.callType}`, async (span) => {
      const { completion, timing } = await this.call(request, ticket, context, span);
      const output = parseOutput(request, completion);
      const status = output.ok ? 'succeeded' : output.status;
      await this.finish(request, ticket, context, span, {
        model: completion.model,
        status,
        refusalCategory: completion.refusalCategory,
        costMicroUsd: completion.costMicroUsd,
        ...completion.usage,
        ...timing,
      });
      if (output.ok) {
        const { costMicroUsd, simulated } = completion;
        return { output: output.value, costMicroUsd, latencyMs: timing.latencyMs, simulated };
      }
      if (output.status === 'refused') {
        throw new AppError(
          'AI_DECLINED',
          'We could not give feedback on this answer. You have not been charged.',
        );
      }
      throw new AppError('AI_UNAVAILABLE', UNAVAILABLE);
    });
  }

  private async call(
    request: StructuredRequest<unknown>,
    ticket: AiTicket,
    context: Omit<AiCallContext, 'owner'>,
    span: Span,
  ): Promise<{ completion: LlmCompletion; timing: Timing }> {
    const startedAt = performance.now();
    const firstToken: { atMs: number | null } = { atMs: null };
    const timing = (): Timing => ({
      latencyMs: Math.round(performance.now() - startedAt),
      timeToFirstTokenMs: firstToken.atMs,
    });
    try {
      const completion = await this.client.complete(request, {
        settings: ticket.settings,
        onText: (snapshot) => {
          firstToken.atMs ??= Math.round(performance.now() - startedAt);
          context.onText?.(snapshot);
        },
      });
      return { completion, timing: timing() };
    } catch (error) {
      this.logger.error({ err: error, callType: request.callType }, 'Model call failed');
      // Once output has started the provider bills for it, so keep the full hold as the cost.
      const costMicroUsd = firstToken.atMs === null ? 0 : ticket.hold.heldMicroUsd;
      await this.finish(request, ticket, context, span, {
        model: ticket.settings.model,
        status: 'failed',
        refusalCategory: null,
        costMicroUsd,
        ...NO_USAGE,
        ...timing(),
      });
      throw new AppError('AI_UNAVAILABLE', UNAVAILABLE, {}, { cause: error });
    }
  }

  /** Corrects the budget and writes the call log. Neither may hide the result of the call itself. */
  private async finish(
    request: StructuredRequest<unknown>,
    ticket: AiTicket,
    context: Omit<AiCallContext, 'owner'>,
    span: Span,
    call: Omit<CallRecord, 'callType' | 'promptVersion' | 'subjectId'>,
  ): Promise<void> {
    const { callType, promptVersion } = request;
    const record = { ...call, callType, promptVersion, subjectId: context.subjectId ?? null };
    const results = await Promise.allSettled([
      this.budget.settle(ticket.hold, call.costMicroUsd),
      this.telemetry.record(ticket.owner, record, span),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.error(
          { err: result.reason as unknown, alert: 'ai_accounting' },
          'AI accounting write failed',
        );
      }
    }
  }
}

/**
 * Every prompt sent must be the one in packages/ai/src/ai-tasks.ts, so the
 * logged prompt version always names the words that were sent. A mismatch is a
 * bug in the code, never something a person can cause.
 */
function assertFromRegistry(request: StructuredRequest<unknown>): void {
  const { prompt } = AI_TASKS[request.callType];
  if (request.promptVersion !== prompt.version || request.instructions !== prompt.instructions) {
    throw new Error(`Request for ${request.callType} was not built from its task registry entry`);
  }
}

type Parsed<Output> =
  { ok: true; value: Output } | { ok: false; status: 'refused' | 'invalid_output' };

function parseOutput<Output>(
  request: StructuredRequest<Output>,
  completion: LlmCompletion,
): Parsed<Output> {
  if (completion.outcome === 'refused') return { ok: false, status: 'refused' };
  if (completion.outcome === 'truncated') return { ok: false, status: 'invalid_output' };
  try {
    const result = request.outputSchema.safeParse(JSON.parse(completion.text));
    if (result.success) return { ok: true, value: result.data };
  } catch {
    // Not JSON: handled as invalid output below.
  }
  return { ok: false, status: 'invalid_output' };
}
