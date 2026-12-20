import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { LedgerEntry } from '@sanvad/contracts';
import { createdAt, owner, primaryId } from './columns.js';

/**
 * Append-only credits ledger: the balance is the sum of `amount`. A trigger in
 * the migrations rejects updates, and deletes outside an account erasure.
 */
export const creditLedger = pgTable(
  'credit_ledger',
  {
    id: primaryId(),
    ...owner(),
    kind: text('kind').$type<LedgerEntry['kind']>().notNull(),
    amount: integer('amount').notNull(),
    reason: text('reason').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    reservationId: uuid('reservation_id'),
    createdAt: createdAt(),
  },
  (t) => [
    index('credit_ledger_user_idx').on(t.userId, t.createdAt),
    // A reservation can be settled once, as either a commit or a release.
    uniqueIndex('credit_ledger_settlement_idx')
      .on(t.reservationId)
      .where(sql`${t.kind} in ('commit', 'release')`),
    check(
      'credit_ledger_sign_chk',
      sql`(${t.kind} in ('grant', 'release', 'refund') and ${t.amount} > 0) or (${t.kind} = 'reserve' and ${t.amount} < 0) or (${t.kind} = 'commit' and ${t.amount} = 0)`,
    ),
  ],
);

/** One row per model call. Holds counts and cost only, never prompt or answer text. */
export const llmCalls = pgTable(
  'llm_calls',
  {
    id: primaryId(),
    ...owner(),
    subjectId: text('subject_id'),
    callType: text('call_type').notNull(),
    promptVersion: text('prompt_version').notNull(),
    model: text('model').notNull(),
    status: text('status', {
      enum: ['succeeded', 'failed', 'refused', 'invalid_output'],
    }).notNull(),
    inputTokens: integer('input_tokens').notNull(),
    cacheReadTokens: integer('cache_read_tokens').notNull(),
    cacheWriteTokens: integer('cache_write_tokens').notNull(),
    outputTokens: integer('output_tokens').notNull(),
    costMicroUsd: bigint('cost_micro_usd', { mode: 'number' }).notNull(),
    latencyMs: integer('latency_ms').notNull(),
    timeToFirstTokenMs: integer('time_to_first_token_ms'),
    refusalCategory: text('refusal_category'),
    createdAt: createdAt(),
  },
  (t) => [
    index('llm_calls_created_idx').on(t.createdAt),
    index('llm_calls_user_idx').on(t.userId, t.createdAt),
  ],
);

/** Security trail. It has no foreign keys because it must outlive the accounts it describes. */
export const auditEvents = pgTable(
  'audit_events',
  {
    id: primaryId(),
    actorId: text('actor_id'),
    action: text('action').notNull(),
    subjectId: text('subject_id'),
    metadata: jsonb('metadata').$type<Record<string, string | number | boolean>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_events_actor_idx').on(t.actorId, t.createdAt),
    index('audit_events_action_idx').on(t.action, t.createdAt),
  ],
);
