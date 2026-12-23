import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, sql } from 'drizzle-orm';
import { canEdit } from '../../db/access.js';
import type { Database } from '../../db/database.js';
import { events, wishes, type WishRow } from '../../db/schema.js';

/** The wall shows at most this many, newest first. */
export const WALL_LIMIT = 100;
/** A flood of unreviewed wishes stops here, so the host's list stays workable. */
export const MAX_PENDING = 200;

@Injectable()
export class WishesRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** A new wish, waiting for review. Null when too many are already waiting. */
  async add(eventId: string, values: { name: string; message: string }): Promise<WishRow | null> {
    return this.db.transaction(async (tx) => {
      // The event row is locked so two quick wishes can't pass the limit together.
      await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for('update');
      const [{ n }] = await tx
        .select({ n: sql<number>`count(*)`.mapWith(Number) })
        .from(wishes)
        .where(and(eq(wishes.eventId, eventId), eq(wishes.status, 'pending')));
      if (n >= MAX_PENDING) return null;
      const [row] = await tx.insert(wishes).values({ ...values, eventId }).returning();
      return row;
    });
  }

  /** What the public wall shows. */
  approved(eventId: string): Promise<WishRow[]> {
    return this.db
      .select()
      .from(wishes)
      .where(and(eq(wishes.eventId, eventId), eq(wishes.status, 'approved')))
      .orderBy(desc(wishes.createdAt))
      .limit(WALL_LIMIT);
  }

  /** Every wish of an event, waiting ones first. Null when the user can't work on the event. */
  async listFor(userId: string, eventId: string): Promise<WishRow[] | null> {
    if (!(await this.canWork(userId, eventId))) return null;
    return this.db
      .select()
      .from(wishes)
      .where(eq(wishes.eventId, eventId))
      .orderBy(sql`(${wishes.status} = 'pending') desc`, desc(wishes.createdAt));
  }

  async review(userId: string, eventId: string, id: string, approved: boolean): Promise<WishRow | null> {
    if (!(await this.canWork(userId, eventId))) return null;
    const [row] = await this.db
      .update(wishes)
      .set({ status: approved ? 'approved' : 'pending', updatedAt: sql`now()` })
      .where(and(eq(wishes.id, id), eq(wishes.eventId, eventId)))
      .returning();
    return row ?? null;
  }

  async delete(userId: string, eventId: string, id: string): Promise<boolean> {
    if (!(await this.canWork(userId, eventId))) return false;
    const rows = await this.db
      .delete(wishes)
      .where(and(eq(wishes.id, id), eq(wishes.eventId, eventId)))
      .returning({ id: wishes.id });
    return rows.length > 0;
  }

  private async canWork(userId: string, eventId: string) {
    const rows = await this.db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(userId)));
    return rows.length > 0;
  }
}
