import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, inArray } from 'drizzle-orm';
import type { Database } from '../../db/database.js';
import { eventFunctions, eventPhotos, events } from '../../db/schema.js';
import { lifecycleOf } from '../lifecycle.js';
import { PhotosService } from './photos.service.js';

const EVERY_SIX_HOURS = 6 * 3_600_000;

/**
 * Deletes an event's photos some time after the celebration (events/lifecycle.ts). The host keeps
 * everything else: the register, replies, wishes, budget and to-do list. Runs a minute after the
 * server starts and every six hours after that; safe to run again and again.
 */
@Injectable()
export class PhotoRetentionService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('PhotoRetention');
  private timers: NodeJS.Timeout[] = [];

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly photos: PhotosService,
  ) {}

  onApplicationBootstrap() {
    const run = () => void this.run().catch((error: unknown) => this.logger.error('Photo clean-up failed', error as Error));
    this.timers = [setTimeout(run, 60_000), setInterval(run, EVERY_SIX_HOURS)];
    for (const t of this.timers) t.unref(); // never keeps the process (or a test) alive
  }

  onModuleDestroy() {
    for (const t of this.timers) clearTimeout(t);
  }

  /** Deletes the photos of every event that is past its photo date. Returns how many events were cleared. */
  async run(now = new Date()): Promise<number> {
    const withPhotos = await this.db.selectDistinct({ eventId: eventPhotos.eventId }).from(eventPhotos);
    if (withPhotos.length === 0) return 0;
    const ids = withPhotos.map((r) => r.eventId);
    const dates = await this.db
      .select({ eventId: eventFunctions.eventId, date: eventFunctions.date })
      .from(eventFunctions)
      .where(inArray(eventFunctions.eventId, ids));
    const due = ids.filter((id) => lifecycleOf(dates.filter((d) => d.eventId === id), now).photosDue);

    for (const eventId of due) {
      const removed = await this.db.delete(eventPhotos).where(eq(eventPhotos.eventId, eventId)).returning({ id: eventPhotos.id });
      await this.photos.deleteFiles(removed.map((r) => r.id));
      await this.db.update(events).set({ photosDeletedAt: now }).where(eq(events.id, eventId));
      this.logger.log(`Deleted ${removed.length} photos of event ${eventId}, past its photo date`);
    }
    return due.length;
  }
}
