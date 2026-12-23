import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { canEdit } from '../../db/access.js';
import type { Database } from '../../db/database.js';
import { eventFunctions, events, invitations, type EventFunctionRow, type EventRow, type InvitationRow } from '../../db/schema.js';

/** Columns the host can set; the event is fixed by the repository. */
export type GuestValues = Partial<
  Pick<InvitationRow, 'name' | 'message' | 'guestGroup' | 'phone' | 'people' | 'notes' | 'invitedAt' | 'invitedVia'>
>;

export interface EventWithFunctions {
  event: EventRow;
  functions: EventFunctionRow[];
}

/**
 * The register, and the event's guest address. Every host query is scoped to
 * the owner through the event, so another user's data is simply not found (N1).
 */
@Injectable()
export class InvitesRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /* ---------- register ---------- */

  async list(ownerId: string, eventId: string): Promise<InvitationRow[] | null> {
    if (!(await this.owns(ownerId, eventId))) return null;
    return this.db
      .select()
      .from(invitations)
      .where(eq(invitations.eventId, eventId))
      .orderBy(asc(invitations.createdAt), asc(invitations.id));
  }

  async create(ownerId: string, eventId: string, values: GuestValues & { name: string }): Promise<InvitationRow | null> {
    if (!(await this.owns(ownerId, eventId))) return null;
    const [row] = await this.db
      .insert(invitations)
      .values({ ...values, eventId })
      .returning();
    return row;
  }

  async update(ownerId: string, eventId: string, id: string, values: GuestValues): Promise<InvitationRow | null> {
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select({ invitation: invitations })
        .from(invitations)
        .innerJoin(events, eq(events.id, invitations.eventId))
        .where(and(eq(invitations.id, id), eq(invitations.eventId, eventId), canEdit(ownerId)))
        .for('update', { of: invitations });
      if (!current) return null;
      const [row] = await tx
        .update(invitations)
        .set({
          ...values,
          // Ticking 'invited' again keeps the first date.
          ...(values.invitedAt && current.invitation.invitedAt ? { invitedAt: current.invitation.invitedAt } : {}),
          updatedAt: sql`now()`,
        })
        .where(eq(invitations.id, id))
        .returning();
      return row;
    });
  }

  async delete(ownerId: string, eventId: string, id: string): Promise<boolean> {
    if (!(await this.owns(ownerId, eventId))) return false;
    const rows = await this.db
      .delete(invitations)
      .where(and(eq(invitations.id, id), eq(invitations.eventId, eventId)))
      .returning({ id: invitations.id });
    return rows.length > 0;
  }

  /* ---------- the event's address ---------- */

  /** The host's event with its functions in order. */
  async ownedEvent(ownerId: string, eventId: string): Promise<EventWithFunctions | null> {
    const [event] = await this.db
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(ownerId)));
    return event ? { event, functions: await this.functionsOf(event.id) } : null;
  }

  async ownsEvent(ownerId: string, eventId: string) {
    return this.owns(ownerId, eventId);
  }

  /** The event behind an address. `ownerId` limits it to the host's own events. */
  async findBySlug(slug: string, ownerId?: string): Promise<EventWithFunctions | null> {
    const [event] = await this.db
      .select()
      .from(events)
      .where(and(eq(events.slug, slug), ownerId ? canEdit(ownerId) : undefined));
    return event ? { event, functions: await this.functionsOf(event.id) } : null;
  }

  async slugTaken(slug: string, exceptEventId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.slug, slug), ne(events.id, exceptEventId)));
    return rows.length > 0;
  }

  async setStatus(eventId: string, status: 'draft' | 'published'): Promise<void> {
    await this.db.update(events).set({ status, updatedAt: sql`now()` }).where(eq(events.id, eventId));
  }

  async setSlug(eventId: string, slug: string): Promise<void> {
    await this.db.update(events).set({ slug }).where(eq(events.id, eventId));
  }

  private functionsOf(eventId: string) {
    return this.db
      .select()
      .from(eventFunctions)
      .where(eq(eventFunctions.eventId, eventId))
      .orderBy(asc(eventFunctions.sortOrder), asc(eventFunctions.createdAt));
  }

  private async owns(ownerId: string, eventId: string) {
    const rows = await this.db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(ownerId)));
    return rows.length > 0;
  }
}
