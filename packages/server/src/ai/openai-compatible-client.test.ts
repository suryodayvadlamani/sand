import { AI_TASKS, CALL_TYPES, practiceFeedbackRequest, type ModelSettings } from '@sanvad/ai';
import { describe, expect, it } from 'vitest';
import { OpenAiCompatibleLlmClient } from './openai-compatible-client.js';

const request = practiceFeedbackRequest({
  question: { prompt: 'Why this role?', competency: 'role_fit', difficulty: 'easy', lookFor: [] },
  answer: 'Because I have built payment systems for four years.',
  profile: null,
});
const settings: ModelSettings = {
  model: 'some-model',
  effort: 'low',
  maxOutputTokens: 8_000,
  price: { input: 1, cacheRead: 1, cacheWrite: 1, output: 2 },
};

type Json = Record<string, unknown>;

/** Serves one canned event stream and keeps the request that was sent. */
function fakeApi(options: {
  provider?: 'gemini' | 'openai' | 'custom';
  text?: string[];
  finishReason?: string;
}) {
  const choice = (delta: Json, finish_reason: string | null = null) => ({
    model: 'some-model-001',
    choices: [{ index: 0, delta, finish_reason }],
  });
  const chunks: Json[] = [
    ...(options.text ?? ['{}']).map((content) => choice({ content })),
    choice({}, options.finishReason ?? 'stop'),
    // As Gemini reports it: 300 thinking tokens appear only in the total.
    {
      model: 'some-model-001',
      choices: [],
      usage: { prompt_tokens: 1_000, completion_tokens: 200, total_tokens: 1_500 },
    },
  ];
  const sent: { url?: string; body?: Json; key?: string | null } = {};
  const fetch = (url: unknown, init?: RequestInit): Promise<Response> => {
    sent.url = String(url);
    sent.body = JSON.parse(init?.body as string) as Json;
    sent.key = new Headers(init?.headers).get('authorization');
    const body = [...chunks.map((chunk) => JSON.stringify(chunk)), '[DONE]']
      .map((data) => `data: ${data}\n\n`)
      .join('');
    return Promise.resolve(
      new Response(body, { headers: { 'content-type': 'text/event-stream' } }),
    );
  };
  const client = new OpenAiCompatibleLlmClient({
    provider: options.provider ?? 'gemini',
    apiKey: 'test-key',
    baseUrl: 'https://model.example/v1/',
    fetch,
  });
  return { sent, client };
}

describe('OpenAiCompatibleLlmClient', () => {
  it('streams text and counts thinking as output', async () => {
    const { client } = fakeApi({ text: ['{"summary":', '"Good"}'] });
    const snapshots: string[] = [];
    const result = await client.complete(request, {
      settings,
      onText: (text) => snapshots.push(text),
    });
    expect(snapshots).toEqual(['{"summary":', '{"summary":"Good"}']);
    expect(result).toMatchObject({
      model: 'some-model-001',
      outcome: 'complete',
      text: '{"summary":"Good"}',
      usage: { inputTokens: 1_000, outputTokens: 500 },
      costMicroUsd: 2_000,
      simulated: false,
    });
  });

  it('sends the configured model, key and address, with a JSON schema', async () => {
    const { client, sent } = fakeApi({});
    await client.complete(request, { settings, onText: () => undefined });
    expect(sent.url).toBe('https://model.example/v1/chat/completions');
    expect(sent.key).toBe('Bearer test-key');
    expect(sent.body).toMatchObject({
      model: 'some-model',
      max_tokens: 8_000,
      reasoning_effort: 'low',
      response_format: { type: 'json_schema', json_schema: { name: 'practice_feedback' } },
    });
  });

  it('uses the settings each kind of provider accepts', async () => {
    const openai = fakeApi({ provider: 'openai' });
    await openai.client.complete(request, { settings, onText: () => undefined });
    expect(openai.sent.body).toMatchObject({ max_completion_tokens: 8_000 });
    expect(openai.sent.body).not.toHaveProperty('max_tokens');
    const custom = fakeApi({ provider: 'custom' });
    await custom.client.complete(request, { settings, onText: () => undefined });
    expect(custom.sent.body).not.toHaveProperty('reasoning_effort');
  });

  it.each(CALL_TYPES)('can describe the output of %s', async (callType) => {
    const { client, sent } = fakeApi({});
    const { outputSchema } = AI_TASKS[callType];
    await client.complete(
      { ...request, callType, outputSchema },
      { settings, onText: () => undefined },
    );
    expect(sent.body).toMatchObject({ response_format: { json_schema: { strict: true } } });
  });

  it.each([
    ['content_filter', 'refused'],
    ['length', 'truncated'],
  ])('maps %s to %s', async (finishReason, outcome) => {
    const { client } = fakeApi({ finishReason });
    const result = await client.complete(request, { settings, onText: () => undefined });
    expect(result.outcome).toBe(outcome);
  });
});
