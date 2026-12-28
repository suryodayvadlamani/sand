import { Inject, Injectable } from '@nestjs/common';
import { schema, type Database, type DatabaseExecutor } from '@sanvad/db';
import { DATABASE } from '../platform/tokens.js';

export type AuditAction =
  | 'auth.signed_in'
  | 'auth.signed_up'
  | 'consent.recorded'
  | 'privacy.exported'
  | 'privacy.deletion_requested'
  | 'privacy.deleted'
  | 'admin.ai_usage_viewed'
  | 'admin.ai_usage_by_user_viewed';

export type AuditEvent = {
  action: AuditAction;
  actorId: string | null;
  subjectId?: string;
  metadata?: Record<string, string | number | boolean>;
};

@Injectable()
export class AuditLog {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async record(event: AuditEvent, executor: DatabaseExecutor = this.db): Promise<void> {
    await executor.insert(schema.auditEvents).values({
      action: event.action,
      actorId: event.actorId,
      subjectId: event.subjectId ?? null,
      metadata: event.metadata ?? {},
    });
  }
}
