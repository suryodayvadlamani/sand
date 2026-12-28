import { AI_TASKS, CALL_TYPES } from '@sanvad/ai';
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
  it.each([
    ['an unknown model', { AI_PRACTICE_FEEDBACK_MODEL: 'gpt-x' }, /AI_PRACTICE_FEEDBACK_MODEL/],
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
