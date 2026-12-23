import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { canEdit } from '../db/access.js';
import type { Database } from '../db/database.js';
import {
  eventFunctions,
  eventPartners,
  events,
  partnerEnquiries,
  partnerProfiles,
  partnerReviews,
  type EventPartnerRow,
  type PartnerEnquiryRow,
  type PartnerProfileRow,
  type PartnerReviewRow,
} from '../db/schema.js';

/** A flood of unread enquiries stops here, so the photographer's list stays workable. */
export const MAX_NEW_ENQUIRIES = 300;

@Injectable()
export class EngagementRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /* ---------- enquiries (I6) ---------- */

  /** Saves an enquiry. Null when the photographer already has too many unread. */
  async addEnquiry(
    profileId: string,
    values: { name: string; phone: string; message: string; eventDate: string | null },
  ): Promise<PartnerEnquiryRow | null> {
    return this.db.transaction(async (tx) => {
      await tx.select({ id: partnerProfiles.id }).from(partnerProfiles).where(eq(partnerProfiles.id, profileId)).for('update');
      const [{ n }] = await tx
        .select({ n: sql<number>`count(*)`.mapWith(Number) })
        .from(partnerEnquiries)
        .where(and(eq(partnerEnquiries.profileId, profileId), eq(partnerEnquiries.status, 'new')));
      if (n >= MAX_NEW_ENQUIRIES) return null;
      const [row] = await tx.insert(partnerEnquiries).values({ ...values, profileId }).returning();
      return row;
    });
  }

  listEnquiries(profileId: string): Promise<PartnerEnquiryRow[]> {
    return this.db
      .select()
      .from(partnerEnquiries)
      .where(eq(partnerEnquiries.profileId, profileId))
      .orderBy(desc(partnerEnquiries.createdAt));
  }

  async setEnquiryStatus(profileId: string, id: string, status: 'new' | 'read'): Promise<PartnerEnquiryRow | null> {
    const [row] = await this.db
      .update(partnerEnquiries)
      .set({ status })
      .where(and(eq(partnerEnquiries.id, id), eq(partnerEnquiries.profileId, profileId)))
      .returning();
    return row ?? null;
  }

  async deleteEnquiry(profileId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(partnerEnquiries)
      .where(and(eq(partnerEnquiries.id, id), eq(partnerEnquiries.profileId, profileId)))
      .returning({ id: partnerEnquiries.id });
    return rows.length > 0;
  }

  /* ---------- crediting a photographer on an event (D14) ---------- */

  /** The event's credit with the photographer, and whether the user may work on the event. Null when they may not. */
  async creditFor(userId: string, eventId: string) {
    const [event] = await this.db
      .select({ event: events, firstDate: sql<string | null>`(select min(${eventFunctions.date}) from ${eventFunctions} where ${eventFunctions.eventId} = ${events.id})` })
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(userId)));
    if (!event) return null;
    const [credit] = await this.db
      .select({ credit: eventPartners, profile: partnerProfiles })
      .from(eventPartners)
      .innerJoin(partnerProfiles, eq(partnerProfiles.id, eventPartners.profileId))
      .where(eq(eventPartners.eventId, eventId));
    return { event: event.event, firstDate: event.firstDate, credit: credit ?? null };
  }

  /** Credits a photographer, replacing any earlier one. A new photographer must accept again. */
  async setCredit(eventId: string, profileId: string): Promise<EventPartnerRow> {
    const [row] = await this.db
      .insert(eventPartners)
      .values({ eventId, profileId })
      .onConflictDoUpdate({
        target: eventPartners.eventId,
        set: {
          profileId,
          // The same photographer keeps their answer; a different one starts again.
          status: sql`case when ${eventPartners.profileId} = ${profileId} then ${eventPartners.status} else 'pending' end`,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return row;
  }

  async removeCredit(eventId: string): Promise<boolean> {
    const rows = await this.db.delete(eventPartners).where(eq(eventPartners.eventId, eventId)).returning({ id: eventPartners.eventId });
    return rows.length > 0;
  }

  /** The events that credit this photographer: only what they need to answer. */
  requestsFor(profileId: string) {
    return this.db
      .select({
        event: events,
        status: eventPartners.status,
        firstDate: sql<string | null>`(select min(${eventFunctions.date}) from ${eventFunctions} where ${eventFunctions.eventId} = ${events.id})`,
      })
      .from(eventPartners)
      .innerJoin(events, eq(events.id, eventPartners.eventId))
      .where(eq(eventPartners.profileId, profileId))
      .orderBy(desc(eventPartners.createdAt));
  }

  /**
   * Sets the album and stream links of an event that credits this photographer
   * and whose credit they accepted. Null when there is no such credit.
   */
  async setLinks(
    profileId: string,
    eventId: string,
    values: { albumUrl?: string | null; streamUrl?: string | null; streamStartsAt?: Date | null },
  ): Promise<{ albumUrl: string | null; streamUrl: string | null; streamStartsAt: Date | null } | null> {
    const changes = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
    const [row] = await this.db
      .update(events)
      .set({ ...changes, updatedAt: sql`now()` })
      .where(
        and(
          eq(events.id, eventId),
          sql`exists (select 1 from ${eventPartners} where ${eventPartners.eventId} = ${events.id} and ${eventPartners.profileId} = ${profileId} and ${eventPartners.status} = 'accepted')`,
        ),
      )
      .returning({ albumUrl: events.albumUrl, streamUrl: events.streamUrl, streamStartsAt: events.streamStartsAt });
    return row ?? null;
  }

  async respond(profileId: string, eventId: string, status: 'accepted' | 'declined'): Promise<boolean> {
    const rows = await this.db
      .update(eventPartners)
      .set({ status, updatedAt: sql`now()` })
      .where(and(eq(eventPartners.eventId, eventId), eq(eventPartners.profileId, profileId)))
      .returning({ id: eventPartners.eventId });
    return rows.length > 0;
  }

  /** The photographer shown on an invitation: only an accepted credit of a live profile. */
  async publicCredit(eventId: string): Promise<Pick<PartnerProfileRow, 'studioName' | 'slug'> | null> {
    const [row] = await this.db
      .select({ studioName: partnerProfiles.studioName, slug: partnerProfiles.slug })
      .from(eventPartners)
      .innerJoin(partnerProfiles, eq(partnerProfiles.id, eventPartners.profileId))
      .where(and(eq(eventPartners.eventId, eventId), eq(eventPartners.status, 'accepted'), eq(partnerProfiles.status, 'live')));
    return row ?? null;
  }

  /* ---------- reviews (I8) ---------- */

  async reviewOfEvent(eventId: string): Promise<PartnerReviewRow | null> {
    const [row] = await this.db.select().from(partnerReviews).where(eq(partnerReviews.eventId, eventId));
    return row ?? null;
  }

  /** One review per event: writing again edits it (and a hidden one stays hidden). */
  async saveReview(values: {
    profileId: string;
    eventId: string;
    authorId: string;
    eventTitle: string;
    rating: number;
    comment: string | null;
  }): Promise<PartnerReviewRow> {
    const [row] = await this.db
      .insert(partnerReviews)
      .values(values)
      .onConflictDoUpdate({
        target: partnerReviews.eventId,
        set: { rating: values.rating, comment: values.comment, eventTitle: values.eventTitle, updatedAt: sql`now()` },
      })
      .returning();
    return row;
  }

  shownReviews(profileId: string): Promise<PartnerReviewRow[]> {
    return this.db
      .select()
      .from(partnerReviews)
      .where(and(eq(partnerReviews.profileId, profileId), eq(partnerReviews.status, 'shown')))
      .orderBy(desc(partnerReviews.createdAt));
  }

  /** Average stars and number of reviews, for the profiles given (shown reviews only). */
  async ratings(profileIds: string[]): Promise<Map<string, { average: number; count: number }>> {
    if (profileIds.length === 0) return new Map();
    const rows = await this.db
      .select({
        profileId: partnerReviews.profileId,
        average: sql<number>`avg(${partnerReviews.rating})`.mapWith(Number),
        count: sql<number>`count(*)`.mapWith(Number),
      })
      .from(partnerReviews)
      .where(and(inArray(partnerReviews.profileId, profileIds), eq(partnerReviews.status, 'shown')))
      .groupBy(partnerReviews.profileId);
    return new Map(rows.map((r) => [r.profileId, { average: Math.round(r.average * 10) / 10, count: r.count }]));
  }

  adminReviews() {
    return this.db
      .select({ review: partnerReviews, studioName: partnerProfiles.studioName })
      .from(partnerReviews)
      .innerJoin(partnerProfiles, eq(partnerProfiles.id, partnerReviews.profileId))
      .orderBy(desc(partnerReviews.createdAt));
  }

  async setReviewStatus(id: string, status: 'shown' | 'hidden'): Promise<boolean> {
    const rows = await this.db
      .update(partnerReviews)
      .set({ status, updatedAt: sql`now()` })
      .where(eq(partnerReviews.id, id))
      .returning({ id: partnerReviews.id });
    return rows.length > 0;
  }
}
