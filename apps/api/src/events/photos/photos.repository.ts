import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, eq, inArray, max, sql } from 'drizzle-orm';
import { canEdit } from '../../db/access.js';
import type { Database } from '../../db/database.js';
import { eventFunctions, eventPhotos, events, type EventPhotoRow } from '../../db/schema.js';

export type PhotoKind = 'hero' | 'gallery';

/** Photo queries, scoped to the event's owner in the query itself (N1). */
@Injectable()
export class PhotosRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async ownsEvent(ownerId: string, eventId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(ownerId)));
    return rows.length > 0;
  }

  /** The function dates, to know whether the celebration is long over. */
  async functionDates(eventId: string): Promise<{ date: string | null }[]> {
    return this.db.select({ date: eventFunctions.date }).from(eventFunctions).where(eq(eventFunctions.eventId, eventId));
  }

  forEvent(eventId: string): Promise<EventPhotoRow[]> {
    return this.db
      .select()
      .from(eventPhotos)
      .where(eq(eventPhotos.eventId, eventId))
      .orderBy(asc(eventPhotos.sortOrder), asc(eventPhotos.createdAt));
  }

  /** The ids of all photos of an event, to delete their files. */
  async idsForEvent(eventId: string): Promise<string[]> {
    const rows = await this.db.select({ id: eventPhotos.id }).from(eventPhotos).where(eq(eventPhotos.eventId, eventId));
    return rows.map((r) => r.id);
  }

  /**
   * Adds a photo. A hero replaces the event's previous hero (returned, so its
   * files can be deleted); a gallery photo goes last, within `maxGallery`.
   */
  async add(
    ownerId: string,
    photo: { id: string; eventId: string; kind: PhotoKind; width: number; height: number },
    maxGallery: number,
  ): Promise<{ status: 'added'; row: EventPhotoRow; replacedId: string | null } | { status: 'not-found' | 'full' }> {
    return this.db.transaction(async (tx) => {
      // Locks the event row: parallel uploads can't pass the gallery limit together.
      const owned = await tx
        .update(events)
        .set({ updatedAt: sql`now()` })
        .where(and(eq(events.id, photo.eventId), canEdit(ownerId)))
        .returning({ id: events.id });
      if (owned.length === 0) return { status: 'not-found' as const };

      let replacedId: string | null = null;
      let sortOrder = 0;
      if (photo.kind === 'hero') {
        const old = await tx
          .delete(eventPhotos)
          .where(and(eq(eventPhotos.eventId, photo.eventId), eq(eventPhotos.kind, 'hero')))
          .returning({ id: eventPhotos.id });
        replacedId = old[0]?.id ?? null;
      } else {
        const [{ total, last }] = await tx
          .select({ total: count(), last: max(eventPhotos.sortOrder) })
          .from(eventPhotos)
          .where(and(eq(eventPhotos.eventId, photo.eventId), eq(eventPhotos.kind, 'gallery')));
        if (total >= maxGallery) return { status: 'full' as const };
        sortOrder = (last ?? -1) + 1;
      }
      const [row] = await tx.insert(eventPhotos).values({ ...photo, sortOrder }).returning();
      return { status: 'added' as const, row, replacedId };
    });
  }

  async setFocus(ownerId: string, eventId: string, photoId: string, focalX: number, focalY: number) {
    const [row] = await this.db
      .update(eventPhotos)
      .set({ focalX, focalY })
      .where(
        and(
          eq(eventPhotos.id, photoId),
          eq(eventPhotos.eventId, eventId),
          inArray(eventPhotos.eventId, this.ownedEventIds(ownerId)),
        ),
      )
      .returning();
    return row ?? null;
  }

  async delete(ownerId: string, eventId: string, photoId: string): Promise<boolean> {
    const rows = await this.db
      .delete(eventPhotos)
      .where(
        and(
          eq(eventPhotos.id, photoId),
          eq(eventPhotos.eventId, eventId),
          inArray(eventPhotos.eventId, this.ownedEventIds(ownerId)),
        ),
      )
      .returning({ id: eventPhotos.id });
    return rows.length > 0;
  }

  /**
   * Puts the gallery in the given order. `ids` must be exactly the event's
   * gallery photos: 'not-found' | 'mismatch' | 'ok'.
   */
  async reorderGallery(ownerId: string, eventId: string, ids: string[]) {
    return this.db.transaction(async (tx) => {
      const owned = await tx
        .update(events)
        .set({ updatedAt: sql`now()` })
        .where(and(eq(events.id, eventId), canEdit(ownerId)))
        .returning({ id: events.id });
      if (owned.length === 0) return 'not-found' as const;
      const current = await tx
        .select({ id: eventPhotos.id })
        .from(eventPhotos)
        .where(and(eq(eventPhotos.eventId, eventId), eq(eventPhotos.kind, 'gallery')));
      const known = new Set(current.map((r) => r.id));
      if (ids.length !== known.size || new Set(ids).size !== ids.length || !ids.every((id) => known.has(id))) {
        return 'mismatch' as const;
      }
      for (const [i, id] of ids.entries()) {
        await tx.update(eventPhotos).set({ sortOrder: i }).where(eq(eventPhotos.id, id));
      }
      return 'ok' as const;
    });
  }

  private ownedEventIds(ownerId: string) {
    return this.db.select({ id: events.id }).from(events).where(canEdit(ownerId));
  }
}
