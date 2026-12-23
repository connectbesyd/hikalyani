import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq, inArray, max, min, sql } from 'drizzle-orm';
import { canEdit } from '../db/access.js';
import type { Database } from '../db/database.js';
import { eventFunctions, eventPhotos, eventTasks, events, invitations, replies, type EventFunctionRow, type EventRow } from '../db/schema.js';

type EventChanges = Partial<
  Pick<
    EventRow,
    | 'type'
    | 'name1'
    | 'name2'
    | 'welcomeLine'
    | 'message'
    | 'replyBy'
    | 'contactPhone'
    | 'template'
    | 'theme'
    | 'accentColor'
    | 'showCountdown'
    | 'showGallery'
    | 'showWishes'
    | 'showStream'
  >
>;
type FunctionChanges = Partial<
  Pick<EventFunctionRow, 'name' | 'date' | 'startTime' | 'endTime' | 'venueName' | 'venueAddress' | 'mapsUrl'>
>;

/**
 * Event queries. Every method takes the owner's id and puts it in the query
 * itself, so another user's event is simply not found (N1).
 */
@Injectable()
export class EventsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Creates the event with its first function, in one transaction. */
  /** The event and its first functions, in the order given. */
  async create(ownerId: string, type: string, functionNames: string[]) {
    return this.db.transaction(async (tx) => {
      const [event] = await tx.insert(events).values({ ownerId, type }).returning();
      const functions = await tx
        .insert(eventFunctions)
        .values(functionNames.map((name, sortOrder) => ({ eventId: event.id, name, sortOrder })))
        .returning();
      return { event, functions: functions.sort((a, b) => a.sortOrder - b.sortOrder) };
    });
  }

  /** The owner's events, most recently edited first, with each one's earliest function date. */
  async listForOwner(ownerId: string) {
    const rows = await this.db
      .select({
        event: events,
        firstDate: min(eventFunctions.date),
        heroId: sql<string | null>`(select ${eventPhotos.id} from ${eventPhotos} where ${eventPhotos.eventId} = ${events.id} and ${eventPhotos.kind} = 'hero')`,
      })
      .from(events)
      .leftJoin(eventFunctions, eq(eventFunctions.eventId, events.id))
      .where(canEdit(ownerId))
      .groupBy(events.id)
      .orderBy(desc(events.updatedAt));
    return rows;
  }

  /** E1: replies and register totals for these events (all of them the caller's own). */
  async countsFor(eventIds: string[]) {
    if (eventIds.length === 0) return { replied: [], register: [], tasks: [] };
    const replied = await this.db
      .select({
        eventId: replies.eventId,
        replies: count(),
        attending: sql<number>`count(*) filter (where ${replies.attending})`.mapWith(Number),
        people: sql<number>`coalesce(sum(${replies.adults} + ${replies.children}) filter (where ${replies.attending}), 0)`.mapWith(Number),
        veg: sql<number>`coalesce(sum(${replies.adults} + ${replies.children}) filter (where ${replies.attending} and ${replies.meal} = 'veg'), 0)`.mapWith(Number),
        nonVeg: sql<number>`coalesce(sum(${replies.adults} + ${replies.children}) filter (where ${replies.attending} and ${replies.meal} = 'non_veg'), 0)`.mapWith(Number),
      })
      .from(replies)
      .where(inArray(replies.eventId, eventIds))
      .groupBy(replies.eventId);
    const register = await this.db
      .select({
        eventId: invitations.eventId,
        guests: count(),
        people: sql<number>`coalesce(sum(${invitations.people}), 0)`.mapWith(Number),
        invited: sql<number>`count(${invitations.invitedAt})`.mapWith(Number),
      })
      .from(invitations)
      .where(inArray(invitations.eventId, eventIds))
      .groupBy(invitations.eventId);
    const tasks = await this.db
      .select({
        eventId: eventTasks.eventId,
        // Open tasks that are late, due today, or whose reminder time has come (India time).
        due: sql<number>`count(*) filter (where not ${eventTasks.done} and (${eventTasks.dueDate} <= (now() at time zone 'Asia/Kolkata')::date or ${eventTasks.remindAt} <= now()))`.mapWith(Number),
      })
      .from(eventTasks)
      .where(inArray(eventTasks.eventId, eventIds))
      .groupBy(eventTasks.eventId);
    return { replied, register, tasks };
  }

  async findOwned(ownerId: string, id: string) {
    const [event] = await this.db
      .select()
      .from(events)
      .where(and(eq(events.id, id), canEdit(ownerId)));
    if (!event) return null;
    const functions = await this.db
      .select()
      .from(eventFunctions)
      .where(eq(eventFunctions.eventId, id))
      .orderBy(asc(eventFunctions.sortOrder), asc(eventFunctions.createdAt));
    return { event, functions };
  }

  async update(ownerId: string, id: string, changes: EventChanges) {
    const [event] = await this.db
      .update(events)
      .set({ ...changes, updatedAt: sql`now()` })
      .where(and(eq(events.id, id), canEdit(ownerId)))
      .returning();
    return event ?? null;
  }

  async delete(ownerId: string, id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(events)
      // Only the owner deletes an event; co-hosts can't.
      .where(and(eq(events.id, id), eq(events.ownerId, ownerId)))
      .returning({ id: events.id });
    return deleted.length > 0;
  }

  /** Adds a function at the end; null when the event isn't the owner's. */
  async addFunction(ownerId: string, eventId: string, name: string) {
    return this.db.transaction(async (tx) => {
      if (!(await this.touchOwned(tx, ownerId, eventId))) return null;
      const [{ last }] = await tx
        .select({ last: max(eventFunctions.sortOrder) })
        .from(eventFunctions)
        .where(eq(eventFunctions.eventId, eventId));
      const [fn] = await tx
        .insert(eventFunctions)
        .values({ eventId, name, sortOrder: (last ?? -1) + 1 })
        .returning();
      return fn;
    });
  }

  async updateFunction(ownerId: string, eventId: string, functionId: string, changes: FunctionChanges) {
    return this.db.transaction(async (tx) => {
      if (!(await this.touchOwned(tx, ownerId, eventId))) return null;
      const [fn] = await tx
        .update(eventFunctions)
        .set(changes)
        .where(and(eq(eventFunctions.id, functionId), eq(eventFunctions.eventId, eventId)))
        .returning();
      return fn ?? null;
    });
  }

  /**
   * Deletes a function, unless it is the event's last one.
   * 'not-found' | 'last-function' | 'deleted'.
   */
  async deleteFunction(ownerId: string, eventId: string, functionId: string) {
    return this.db.transaction(async (tx) => {
      // Locks the event row: two parallel deletes can't both pass the count.
      if (!(await this.touchOwned(tx, ownerId, eventId))) return 'not-found' as const;
      const [{ total }] = await tx
        .select({ total: count() })
        .from(eventFunctions)
        .where(eq(eventFunctions.eventId, eventId));
      const target = await tx
        .select({ id: eventFunctions.id })
        .from(eventFunctions)
        .where(and(eq(eventFunctions.id, functionId), eq(eventFunctions.eventId, eventId)));
      if (target.length === 0) return 'not-found' as const;
      if (total <= 1) return 'last-function' as const;
      await tx.delete(eventFunctions).where(inArray(eventFunctions.id, [functionId]));
      return 'deleted' as const;
    });
  }

  /** Bumps the event's updatedAt (and locks its row) if the owner owns it. */
  private async touchOwned(tx: Parameters<Parameters<Database['transaction']>[0]>[0], ownerId: string, eventId: string) {
    const rows = await tx
      .update(events)
      .set({ updatedAt: sql`now()` })
      .where(and(eq(events.id, eventId), canEdit(ownerId)))
      .returning({ id: events.id });
    return rows.length > 0;
  }
}
