import { text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { organizations, users } from './identity.js';

export const primaryId = () => uuid('id').primaryKey().defaultRandom();
export const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/**
 * Every user-owned row carries both ids from day one, so organizations can be
 * switched on later with row-level security instead of a migration of each table.
 */
export const owner = () => ({
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  orgId: text('org_id')
    .notNull()
    .references(() => organizations.id, { onDelete: 'cascade' }),
});
