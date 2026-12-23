import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { canEdit } from '../../db/access.js';
import type { Database } from '../../db/database.js';
import { events, replies } from '../../db/schema.js';

/** What is stored for a reply. A party that is not coming has no adults, children or food. */
export interface ReplyValues {
  name: string;
  attending: boolean;
  meal: string | null;
  adults: number;
  children: number;
}

@Injectable()
export class RepliesRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /**
   * Saves a guest's reply to an event. With the guest's key, a second reply from the same
   * browser replaces the first, so one family is never counted twice.
   */
  async save(eventId: string, values: ReplyValues, editKey?: string) {
    if (!editKey) {
      const [created] = await this.db
        .insert(replies)
        .values({ ...values, eventId })
        .returning();
      return created;
    }
    const [saved] = await this.db
      .insert(replies)
      .values({ ...values, eventId, editKey })
      .onConflictDoUpdate({
        target: [replies.eventId, replies.editKey],
        targetWhere: sql`edit_key is not null`,
        set: { ...values, updatedAt: sql`now()` },
      })
      .returning();
    return saved;
  }

  /** The event's replies, newest first. Null when not the owner's. */
  async listForOwner(ownerId: string, eventId: string) {
    const [owned] = await this.db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(ownerId)));
    if (!owned) return null;
    return this.db.select().from(replies).where(eq(replies.eventId, eventId)).orderBy(desc(replies.updatedAt));
  }

  /** The owner's reply, or null. */
  async findOwned(ownerId: string, eventId: string, id: string) {
    const [row] = await this.db
      .select({ reply: replies })
      .from(replies)
      .innerJoin(events, eq(events.id, replies.eventId))
      .where(and(eq(replies.id, id), eq(replies.eventId, eventId), canEdit(ownerId)));
    return row?.reply ?? null;
  }

  async update(id: string, values: ReplyValues) {
    const [row] = await this.db
      .update(replies)
      .set({ ...values, updatedAt: sql`now()` })
      .where(eq(replies.id, id))
      .returning();
    return row;
  }

  async deleteOwned(ownerId: string, eventId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(replies)
      .where(
        and(
          eq(replies.id, id),
          eq(replies.eventId, eventId),
          inArray(
            replies.eventId,
            this.db
              .select({ id: events.id })
              .from(events)
              .where(and(eq(events.id, eventId), canEdit(ownerId))),
          ),
        ),
      )
      .returning({ id: replies.id });
    return rows.length > 0;
  }
}
