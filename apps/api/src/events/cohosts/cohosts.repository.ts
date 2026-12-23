import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import { canEdit } from '../../db/access.js';
import type { Database } from '../../db/database.js';
import { eventCohosts, events, users } from '../../db/schema.js';

/** One co-host per event. */
export const MAX_COHOSTS = 1;

export interface CohostRow {
  email: string;
  createdAt: Date;
  /** They have signed in at least once. */
  joined: boolean;
}

@Injectable()
export class CohostsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** The owner and the co-hosts, for anyone who can work on the event. Null when they can't. */
  async list(userId: string, eventId: string) {
    const [event] = await this.db
      .select({ ownerId: events.ownerId, ownerEmail: users.email })
      .from(events)
      .innerJoin(users, eq(users.id, events.ownerId))
      .where(and(eq(events.id, eventId), canEdit(userId)));
    if (!event) return null;
    const cohosts: CohostRow[] = await this.db
      .select({
        email: eventCohosts.email,
        createdAt: eventCohosts.createdAt,
        // Written out in full: inside the subquery a bare column name would mean the inner table's.
        joined: sql<boolean>`exists (select 1 from users u where u.email = event_cohosts.email)`,
      })
      .from(eventCohosts)
      .where(eq(eventCohosts.eventId, eventId))
      .orderBy(asc(eventCohosts.createdAt), asc(eventCohosts.email));
    return { ...event, cohosts };
  }

  /** Adds a co-host if `ownerId` owns the event. */
  async add(ownerId: string, eventId: string, email: string): Promise<'added' | 'not-found' | 'not-owner' | 'already' | 'full'> {
    return this.db.transaction(async (tx) => {
      // Locking the event row keeps two adds from passing the limit together.
      const [event] = await tx
        .select({ ownerId: events.ownerId })
        .from(events)
        .where(and(eq(events.id, eventId), canEdit(ownerId)))
        .for('update');
      if (!event) return 'not-found';
      if (event.ownerId !== ownerId) return 'not-owner';
      const [same] = await tx
        .select({ email: eventCohosts.email })
        .from(eventCohosts)
        .where(and(eq(eventCohosts.eventId, eventId), eq(eventCohosts.email, email)));
      if (same) return 'already';
      const [{ n }] = await tx.select({ n: count() }).from(eventCohosts).where(eq(eventCohosts.eventId, eventId));
      if (n >= MAX_COHOSTS) return 'full';
      const inserted = await tx.insert(eventCohosts).values({ eventId, email }).onConflictDoNothing().returning();
      return inserted.length ? 'added' : 'already';
    });
  }

  /** The owner removes anyone; a co-host can remove only themselves (`selfEmail`). */
  async remove(userId: string, selfEmail: string, eventId: string, email: string): Promise<'removed' | 'not-found' | 'not-allowed'> {
    const [event] = await this.db
      .select({ ownerId: events.ownerId })
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(userId)));
    if (!event) return 'not-found';
    if (event.ownerId !== userId && email !== selfEmail) return 'not-allowed';
    const rows = await this.db
      .delete(eventCohosts)
      .where(and(eq(eventCohosts.eventId, eventId), eq(eventCohosts.email, email)))
      .returning({ email: eventCohosts.email });
    return rows.length ? 'removed' : 'not-found';
  }
}
