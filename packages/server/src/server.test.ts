import { AI_TASKS, CALL_TYPES, worstCaseCostMicroUsd } from '@sanvad/ai';
import { partialFeedbackSchema } from '@sanvad/contracts';
import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { parsePartial } from './ai/partial-json.js';
import { loadBaseConfig } from './config/config.js';
import { createLogger } from './logging/logger.js';

const env = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

const anthropic = { AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'claude-key' };
const gemini = {
  AI_PROVIDER: 'gemini',
  AI_MODEL: 'gemini-3.5-flash-lite',
  AI_API_KEY: 'gemini-key',
  AI_INPUT_PRICE_USD: '0',
  AI_OUTPUT_PRICE_USD: '0',
};

describe('configuration', () => {
  it('applies safe defaults', () => {
    expect(loadBaseConfig(env).ai).toMatchObject({
      provider: 'simulated',
      userDailyLimitMicroUsd: 1_000_000,
      callsPerMinute: 10,
    });
  });
  it('uses each task registry entry when no override is set', () => {
    const { models } = loadBaseConfig({ ...env, AI_PRACTICE_FEEDBACK_MODEL: '' }).ai;
    expect(Object.keys(models)).toEqual(CALL_TYPES);
    for (const callType of CALL_TYPES) expect(models[callType]).toEqual(AI_TASKS[callType].model);
  });
  it('keeps today’s practice feedback defaults', () => {
    expect(loadBaseConfig(env).ai.models.practice_feedback).toEqual({
      model: 'claude-opus-5-5',
      effort: 'low',
      maxOutputTokens: 6_000,
    });
  });
  it('overrides one call type from its own variables', () => {
    expect(
      loadBaseConfig({
        ...env,
        AI_PRACTICE_FEEDBACK_MODEL: 'claude-haiku-5-5',
        AI_PRACTICE_FEEDBACK_EFFORT: 'medium',
        AI_PRACTICE_FEEDBACK_MAX_OUTPUT_TOKENS: '4000',
      }).ai.models.practice_feedback,
    ).toEqual({ model: 'claude-haiku-5-5', effort: 'medium', maxOutputTokens: 4_000 });
  });
  it('uses one model and key for every task with another provider', () => {
    const { ai } = loadBaseConfig({ ...env, ...gemini, ANTHROPIC_API_KEY: 'claude-key' });
    expect(ai.apiKey).toBe('gemini-key');
    expect(ai.baseUrl).toContain('generativelanguage.googleapis.com');
    for (const settings of Object.values(ai.models)) {
      expect(settings.model).toBe('gemini-3.5-flash-lite');
      expect(settings.maxOutputTokens).toBeGreaterThanOrEqual(8_000);
      expect(worstCaseCostMicroUsd(settings, 10_000)).toBe(0);
    }
  });
  it('reaches any other provider at its own address', () => {
    const baseUrl = 'http://localhost:11434/v1';
    const custom = { ...gemini, AI_PROVIDER: 'custom', AI_BASE_URL: baseUrl };
    expect(loadBaseConfig({ ...env, ...custom }).ai).toMatchObject({ provider: 'custom', baseUrl });
  });
  it.each([
    [
      'a model Anthropic does not have',
      { ...anthropic, AI_PRACTICE_FEEDBACK_MODEL: 'gpt-x' },
      /AI_PRACTICE_FEEDBACK_MODEL/,
    ],
    ['another provider without a key', { ...gemini, AI_API_KEY: '' }, /AI_API_KEY/],
    ['another provider without a model', { ...gemini, AI_MODEL: '' }, /AI_MODEL/],
    ['another provider in production', { ...gemini, NODE_ENV: 'production' }, /AI_PROVIDER/],
    ['a custom provider without an address', { ...gemini, AI_PROVIDER: 'custom' }, /AI_BASE_URL/],
    [
      'an address for a provider that has its own',
      { ...gemini, AI_BASE_URL: 'https://example.com/v1' },
      /AI_BASE_URL/,
    ],
    ['one price without the other', { ...gemini, AI_OUTPUT_PRICE_USD: '' }, /AI_INPUT_PRICE_USD/],
    [
      'an output cap above the limit',
      { AI_PRACTICE_FEEDBACK_MAX_OUTPUT_TOKENS: '500000' },
      /AI_PRACTICE_FEEDBACK_MAX_OUTPUT_TOKENS/,
    ],
    ['simulated feedback in production', { NODE_ENV: 'production' }, /AI_PROVIDER/],
    [
      'Anthropic without a key',
      { AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: '' },
      /ANTHROPIC_API_KEY/,
    ],
    ['a wrong database protocol', { DATABASE_URL: 'mysql://localhost/db' }, /DATABASE_URL/],
  ])('rejects %s', (_name, patch, message) => {
    expect(() => loadBaseConfig({ ...env, ...patch })).toThrow(message);
  });
  it('never prints values in its errors', () => {
    expect(() => loadBaseConfig({ ...env, REDIS_URL: 'secret-value' })).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining('secret-value') as string,
      }) as Error,
    );
  });
});

describe('logger', () => {
  it('redacts personal data and secrets', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write: (chunk: Buffer, _encoding, done) => {
        lines.push(chunk.toString());
        done();
      },
    });
    createLogger({ service: 'test', level: 'info', pretty: false }, sink).info(
      { email: 'a@b.co', user: { answer: 'my story' } },
      'hello',
    );
    expect(lines.join('')).toContain('hello');
    expect(lines.join('')).not.toMatch(/a@b\.co|my story/);
  });
});

describe('partial feedback', () => {
  it.each([
    ['{"summary":"You des', { summary: 'You des' }],
    ['{"summary":"Done","strengths":["One","Tw', { summary: 'Done', strengths: ['One', 'Tw'] }],
  ])('reads %s', (text, expected) => {
    expect(parsePartial(partialFeedbackSchema, text)).toEqual(expected);
  });
  it('ignores text that is not JSON', () => {
    expect(parsePartial(partialFeedbackSchema, 'Sorry')).toBeUndefined();
  });
});
