import { Module } from '@nestjs/common';
import type { BaseConfig } from '../config/config.js';
import { CONFIG } from '../platform/tokens.js';
import { RateLimiter } from '../rate-limit/rate-limiter.js';
import { AiBudget } from './ai-budget.js';
import { AiTelemetry } from './ai-telemetry.js';
import { AiService } from './ai.service.js';
import { AnthropicLlmClient } from './anthropic-client.js';
import { LLM_CLIENT, type LlmClient } from './llm-client.js';
import { SimulatedLlmClient } from './simulated-client.js';

export function createLlmClient({ ai }: Pick<BaseConfig, 'ai'>): LlmClient {
  if (ai.provider === 'simulated') return new SimulatedLlmClient();
  if (!ai.apiKey) throw new Error('ANTHROPIC_API_KEY is required when AI_PROVIDER is anthropic');
  return new AnthropicLlmClient({ apiKey: ai.apiKey });
}

@Module({
  providers: [
    AiService,
    AiBudget,
    AiTelemetry,
    RateLimiter,
    { provide: LLM_CLIENT, useFactory: createLlmClient, inject: [CONFIG] },
  ],
  exports: [AiService],
})
export class AiModule {}
