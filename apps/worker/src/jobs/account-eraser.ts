import { Inject, Injectable } from '@nestjs/common';
import { schema, type Database } from '@sanvad/db';
import { AuditLog, DATABASE } from '@sanvad/server';
import { eq, like, sql } from 'drizzle-orm';

/** Permanently removes a person and everything they own. Safe to run twice. */
@Injectable()
export class AccountEraser {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(AuditLog) private readonly audit: AuditLog,
  ) {}

  async erase(userId: string): Promise<'erased' | 'already_gone'> {
    return this.db.transaction(async (tx) => {
      // Lets the ledger's append-only trigger allow deletes in this transaction only.
      await tx.execute(sql`set local sanvad.allow_erasure = 'on'`);
      const [user] = await tx
        .delete(schema.users)
        .where(eq(schema.users.id, userId))
        .returning({ email: schema.users.email });
      if (!user) return 'already_gone';
      await tx
        .delete(schema.organizations)
        .where(eq(schema.organizations.id, `personal-${userId}`));
      // Sign-in codes are keyed by email, so they don't cascade from the user row.
      const suffix = user.email.replace(/[\\%_]/g, (character) => `\\${character}`);
      await tx
        .delete(schema.verifications)
        .where(like(schema.verifications.identifier, `%${suffix}`));
      await this.audit.record({ action: 'privacy.deleted', actorId: null, subjectId: userId }, tx);
      return 'erased';
    });
  }
}
