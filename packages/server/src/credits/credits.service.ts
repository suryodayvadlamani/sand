import { Inject, Injectable } from '@nestjs/common';
import { schema, type Database, type DatabaseExecutor } from '@sanvad/db';
import { canAfford, ledgerAmount, type LedgerKind } from '@sanvad/domain';
import { desc, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { AppError } from '../errors/app-error.js';
import { DATABASE } from '../platform/tokens.js';

export type Owner = { userId: string; orgId: string };
export type Reservation = Owner & { reservationId: string; credits: number };

type Unused = { credits: number; reason: string };

const { creditLedger } = schema;

/**
 * The only writer of the credits ledger. Reserving takes the credits; the
 * reservation is then settled exactly once, by committing or releasing it.
 */
@Injectable()
export class CreditsService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async balance(userId: string, executor: DatabaseExecutor = this.db): Promise<number> {
    const [row] = await executor
      .select({ balance: sql<number>`coalesce(sum(${creditLedger.amount}), 0)::int` })
      .from(creditLedger)
      .where(eq(creditLedger.userId, userId));
    return row?.balance ?? 0;
  }

  recentEntries(userId: string, limit = 50) {
    return this.db
      .select()
      .from(creditLedger)
      .where(eq(creditLedger.userId, userId))
      .orderBy(desc(creditLedger.createdAt), desc(creditLedger.id))
      .limit(limit);
  }

  /** Adds credits once per idempotency key. Repeating the call changes nothing. */
  async grant(
    owner: Owner,
    grant: { credits: number; reason: string; idempotencyKey: string },
    executor: DatabaseExecutor = this.db,
  ): Promise<void> {
    await this.append(executor, owner, 'grant', grant.credits, grant).onConflictDoNothing();
  }

  /**
   * Takes credits for work about to start. Must run inside a transaction: the
   * per-person lock it takes lasts until that transaction ends, which stops two
   * simultaneous submissions from spending the same credit.
   */
  async reserve(
    transaction: DatabaseExecutor,
    owner: Owner,
    request: { credits: number; reason: string },
  ): Promise<Reservation> {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`credits:${owner.userId}`}, 0))`,
    );
    if (!canAfford(await this.balance(owner.userId, transaction), request.credits)) {
      throw new AppError(
        'INSUFFICIENT_CREDITS',
        request.credits === 1
          ? 'You have no credits left for another evaluated answer.'
          : `This needs ${request.credits} credits, and you do not have enough left.`,
      );
    }
    const reservationId = randomUUID();
    await this.append(transaction, owner, 'reserve', request.credits, {
      reason: request.reason,
      idempotencyKey: `reserve:${reservationId}`,
      reservationId,
    });
    return { ...owner, reservationId, credits: request.credits };
  }

  /**
   * Records the spend. Credits that turned out not to be needed are given back
   * as a refund, because a reservation can only be settled whole.
   */
  async commit(
    reservation: Reservation,
    executor: DatabaseExecutor = this.db,
    { reason = 'Answer evaluated', unused }: { reason?: string; unused?: Unused } = {},
  ): Promise<void> {
    await this.settle('commit', reservation, reason, executor);
    if (!unused || unused.credits === 0) return;
    await this.append(executor, reservation, 'refund', unused.credits, {
      reason: unused.reason,
      idempotencyKey: `refund:${reservation.reservationId}`,
      reservationId: reservation.reservationId,
    });
  }

  async release(
    reservation: Reservation,
    executor: DatabaseExecutor = this.db,
    reason = 'Evaluation did not finish',
  ): Promise<void> {
    await this.settle('release', reservation, reason, executor);
  }

  private async settle(
    kind: 'commit' | 'release',
    reservation: Reservation,
    reason: string,
    executor: DatabaseExecutor,
  ): Promise<void> {
    await this.append(executor, reservation, kind, reservation.credits, {
      reason,
      idempotencyKey: `${kind}:${reservation.reservationId}`,
      reservationId: reservation.reservationId,
    });
  }

  private append(
    executor: DatabaseExecutor,
    owner: Owner,
    kind: LedgerKind,
    credits: number,
    entry: { reason: string; idempotencyKey: string; reservationId?: string },
  ) {
    return executor.insert(creditLedger).values({
      userId: owner.userId,
      orgId: owner.orgId,
      kind,
      amount: ledgerAmount(kind, credits),
      reason: entry.reason,
      idempotencyKey: entry.idempotencyKey,
      reservationId: entry.reservationId ?? null,
    });
  }
}
