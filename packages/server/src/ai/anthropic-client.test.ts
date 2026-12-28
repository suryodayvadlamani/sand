import { AI_TASKS, practiceFeedbackRequest, type ModelSettings } from '@sanvad/ai';
import { describe, expect, it } from 'vitest';
import { AnthropicLlmClient } from './anthropic-client.js';

const request = practiceFeedbackRequest({
  question: { prompt: 'Why this role?', competency: 'role_fit', difficulty: 'easy', lookFor: [] },
  answer: 'Because I have built payment systems for four years.',
  profile: null,
});
const settings: ModelSettings = AI_TASKS.practice_feedback.model;

type Json = Record<string, unknown>;

/** Serves one canned event stream and keeps the request body that was sent. */
function fakeApi(options: {
  text: string[];
  stopReason: string;
  stopDetails?: Json;
  iterations?: Json[];
}) {
  const usage = {
    input_tokens: 800,
    output_tokens: 1,
    cache_read_input_tokens: 3_000,
    cache_creation_input_tokens: 0,
  };
  const events: Json[] = [
    {
      type: 'message_start',
      message: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: settings.model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage,
      },
    },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...options.text.map((text) => ({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text },
    })),
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: {
        stop_reason: options.stopReason,
        stop_sequence: null,
        stop_details: options.stopDetails ?? null,
      },
      usage: {
        ...usage,
        output_tokens: 1_200,
        ...(options.iterations && { iterations: options.iterations }),
      },
    },
    { type: 'message_stop' },
  ];
  const sent: { body?: Json; beta?: string | null } = {};
  const fetch = (_url: unknown, init?: RequestInit): Promise<Response> => {
    sent.body = JSON.parse(init?.body as string) as Json;
    sent.beta = new Headers(init?.headers).get('anthropic-beta');
    const body = events
      .map((event) => `event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`)
      .join('');
    return Promise.resolve(
      new Response(body, { headers: { 'content-type': 'text/event-stream' } }),
    );
  };
  return {
    sent,
    client: new AnthropicLlmClient({ apiKey: 'test-key', fetch: fetch }),
  };
}

describe('AnthropicLlmClient', () => {
  it('streams text and reports usage and cost', async () => {
    const { client } = fakeApi({ text: ['{"summary":', '"Good"}'], stopReason: 'end_turn' });
    const snapshots: string[] = [];
    const result = await client.complete(request, {
      settings,
      onText: (text) => snapshots.push(text),
    });
    expect(snapshots).toEqual(['{"summary":', '{"summary":"Good"}']);
    expect(result).toMatchObject({
      outcome: 'complete',
      text: '{"summary":"Good"}',
      costMicroUsd: 27_800,
      simulated: false,
    });
  });

  it('sends effort, a JSON schema, cache breakpoints and refusal fallbacks', async () => {
    const { client, sent } = fakeApi({ text: ['{}'], stopReason: 'end_turn' });
    await client.complete(request, { settings, onText: () => undefined });
    expect(sent.beta).toContain('server-side-fallback-2026-07-01');
    expect(sent.body).toMatchObject({
      model: 'claude-opus-5-5',
      max_tokens: settings.maxOutputTokens,
      fallbacks: 'default',
      output_config: { effort: settings.effort, format: { type: 'json_schema' } },
      system: [{ cache_control: { type: 'ephemeral' } }],
      messages: [{ content: [{ cache_control: { type: 'ephemeral' } }, { text: request.input }] }],
    });
    for (const removed of ['temperature', 'top_p', 'thinking'])
      expect(sent.body).not.toHaveProperty(removed);
  });

  it('leaves fallbacks off for Haiku, which does not support them', async () => {
    const { client, sent } = fakeApi({ text: ['{}'], stopReason: 'end_turn' });
    await client.complete(request, {
      settings: { ...settings, model: 'claude-haiku-5-5' },
      onText: () => undefined,
    });
    expect(sent.body).not.toHaveProperty('fallbacks');
  });

  it.each([
    ['refusal', 'refused'],
    ['max_tokens', 'truncated'],
  ])('maps %s to %s', async (stopReason, outcome) => {
    const stopDetails = { type: 'refusal', category: 'cyber', explanation: null };
    const { client } = fakeApi({
      text: [''],
      stopReason,
      ...(stopReason === 'refusal' && { stopDetails }),
    });
    const result = await client.complete(request, { settings, onText: () => undefined });
    expect(result.outcome).toBe(outcome);
    expect(result.refusalCategory).toBe(stopReason === 'refusal' ? 'cyber' : null);
  });

  it('prices each attempt at its own model after a fallback', async () => {
    const tokens = {
      cache_creation: null,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      input_tokens: 1_000,
      output_tokens: 100,
    };
    const { client } = fakeApi({
      text: ['{}'],
      stopReason: 'end_turn',
      iterations: [
        { ...tokens, type: 'message', model: 'claude-opus-5-5' },
        { ...tokens, type: 'fallback_message', model: 'claude-opus-4-8' },
      ],
    });
    const result = await client.complete(request, { settings, onText: () => undefined });
    expect(result.costMicroUsd).toBe(1_000 * 4 + 100 * 20 + 1_000 * 5 + 100 * 25);
  });
});
