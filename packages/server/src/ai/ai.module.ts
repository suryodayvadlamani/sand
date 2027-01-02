import { Module } from '@nestjs/common';
import type { BaseConfig } from '../config/config.js';
import { CONFIG } from '../platform/tokens.js';
import { RateLimiter } from '../rate-limit/rate-limiter.js';
import { AiBudget } from './ai-budget.js';
import { AiTelemetry } from './ai-telemetry.js';
import { AiService } from './ai.service.js';
import { AnthropicLlmClient } from './anthropic-client.js';
import { LLM_CLIENT, type LlmClient } from './llm-client.js';
import { OpenAiCompatibleLlmClient } from './openai-compatible-client.js';
import { SimulatedLlmClient } from './simulated-client.js';

export function createLlmClient({ ai }: Pick<BaseConfig, 'ai'>): LlmClient {
  if (ai.provider === 'simulated') return new SimulatedLlmClient();
  const { provider, apiKey, baseUrl } = ai;
  if (!apiKey) throw new Error(`An API key is required when AI_PROVIDER is ${provider}`);
  if (provider === 'anthropic') return new AnthropicLlmClient({ apiKey });
  if (!baseUrl) throw new Error(`A base URL is required when AI_PROVIDER is ${provider}`);
  return new OpenAiCompatibleLlmClient({ provider, apiKey, baseUrl });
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
