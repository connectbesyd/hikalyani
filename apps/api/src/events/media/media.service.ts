import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, sql } from 'drizzle-orm';
import { canEdit } from '../../db/access.js';
import type { Database } from '../../db/database.js';
import { events, type EventRow } from '../../db/schema.js';
import type { MediaInput } from './media.schemas.js';

/** D9: the album and live stream links of an event, as the host sees them. */
export interface MediaView {
  albumUrl: string | null;
  streamUrl: string | null;
  streamStartsAt: Date | null;
  showAlbum: boolean;
  showStream: boolean;
}

export const mediaView = (e: Pick<EventRow, 'albumUrl' | 'streamUrl' | 'streamStartsAt' | 'showAlbum' | 'showStream'>): MediaView => ({
  albumUrl: e.albumUrl,
  streamUrl: e.streamUrl,
  streamStartsAt: e.streamStartsAt,
  showAlbum: e.showAlbum,
  showStream: e.showStream,
});

@Injectable()
export class MediaService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async get(userId: string, eventId: string): Promise<MediaView> {
    const [row] = await this.db
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(userId)));
    if (!row) throw new NotFoundException('Event not found');
    return mediaView(row);
  }

  /** What is not sent stays. Clearing a link: send null or an empty string. */
  async set(userId: string, eventId: string, input: MediaInput): Promise<MediaView> {
    const changes = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    const [row] = await this.db
      .update(events)
      .set({ ...changes, updatedAt: sql`now()` })
      .where(and(eq(events.id, eventId), canEdit(userId)))
      .returning();
    if (!row) throw new NotFoundException('Event not found');
    return mediaView(row);
  }
}
