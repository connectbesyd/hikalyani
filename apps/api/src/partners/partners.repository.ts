import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import {
  partnerPhotos,
  partnerProfiles,
  users,
  type PartnerPhotoRow,
  type PartnerProfileRow,
} from '../db/schema.js';

export type PartnerPhotoKind = 'cover' | 'gallery';

/** What the photographer can change; owner, address and status are set by the app. */
export type ProfileValues = Partial<
  Pick<
    PartnerProfileRow,
    'studioName' | 'ownerName' | 'phone' | 'district' | 'areas' | 'services' | 'about' | 'packages' | 'videos' | 'instagram' | 'website'
  >
>;

@Injectable()
export class PartnersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findByOwner(ownerId: string): Promise<PartnerProfileRow | null> {
    const [row] = await this.db.select().from(partnerProfiles).where(eq(partnerProfiles.ownerId, ownerId));
    return row ?? null;
  }

  async findBySlug(slug: string): Promise<PartnerProfileRow | null> {
    const [row] = await this.db.select().from(partnerProfiles).where(eq(partnerProfiles.slug, slug));
    return row ?? null;
  }

  async slugTaken(slug: string, exceptProfileId?: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: partnerProfiles.id })
      .from(partnerProfiles)
      .where(and(eq(partnerProfiles.slug, slug), exceptProfileId ? ne(partnerProfiles.id, exceptProfileId) : undefined));
    return rows.length > 0;
  }

  async create(ownerId: string, slug: string, values: ProfileValues & { studioName: string }) {
    const [row] = await this.db
      .insert(partnerProfiles)
      .values({ ...values, ownerId, slug })
      .returning();
    return row;
  }

  async update(id: string, values: ProfileValues & { slug?: string }) {
    const [row] = await this.db
      .update(partnerProfiles)
      .set({ ...values, updatedAt: sql`now()` })
      .where(eq(partnerProfiles.id, id))
      .returning();
    return row;
  }

  /** Makes a profile live or hides it again. The address is fixed the first time it goes live. */
  async setStatus(id: string, status: 'draft' | 'live'): Promise<PartnerProfileRow | null> {
    const [row] = await this.db
      .update(partnerProfiles)
      .set({
        status,
        updatedAt: sql`now()`,
        ...(status === 'live' ? { liveAt: sql`coalesce(${partnerProfiles.liveAt}, now())` } : {}),
      })
      .where(eq(partnerProfiles.id, id))
      .returning();
    return row ?? null;
  }

  /** Live profiles for the directory, newest first. */
  listLive(filter: { district?: string; service?: string; q?: string }): Promise<PartnerProfileRow[]> {
    const like = filter.q ? `%${filter.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
    return this.db
      .select()
      .from(partnerProfiles)
      .where(
        and(
          eq(partnerProfiles.status, 'live'),
          filter.district ? eq(partnerProfiles.district, filter.district) : undefined,
          filter.service ? sql`${partnerProfiles.services} ? ${filter.service}` : undefined,
          like
            ? or(ilike(partnerProfiles.studioName, like), ilike(partnerProfiles.areas, like), ilike(partnerProfiles.about, like))
            : undefined,
        ),
      )
      .orderBy(desc(partnerProfiles.liveAt));
  }

  /** Everything for the admin: every profile with its owner's email. */
  listAll() {
    return this.db
      .select({ profile: partnerProfiles, email: users.email })
      .from(partnerProfiles)
      .innerJoin(users, eq(users.id, partnerProfiles.ownerId))
      .orderBy(desc(partnerProfiles.createdAt));
  }

  async findById(id: string): Promise<PartnerProfileRow | null> {
    const [row] = await this.db.select().from(partnerProfiles).where(eq(partnerProfiles.id, id));
    return row ?? null;
  }

  /* ---------- photos ---------- */

  photosOf(profileIds: string[]): Promise<PartnerPhotoRow[]> {
    if (profileIds.length === 0) return Promise.resolve([]);
    return this.db
      .select()
      .from(partnerPhotos)
      .where(inArray(partnerPhotos.profileId, profileIds))
      .orderBy(asc(partnerPhotos.sortOrder), asc(partnerPhotos.createdAt));
  }

  /**
   * Adds a photo. A cover replaces the previous cover (returned, so its files
   * can go); a gallery photo goes last, within `maxGallery`.
   */
  async addPhoto(
    profileId: string,
    photo: { id: string; kind: PartnerPhotoKind; width: number; height: number },
    maxGallery: number,
  ): Promise<{ status: 'added'; row: PartnerPhotoRow; replacedId: string | null } | { status: 'full' }> {
    return this.db.transaction(async (tx) => {
      // Locks the profile row, so parallel uploads can't pass the limit together.
      await tx.select({ id: partnerProfiles.id }).from(partnerProfiles).where(eq(partnerProfiles.id, profileId)).for('update');
      let replacedId: string | null = null;
      let sortOrder = 0;
      if (photo.kind === 'cover') {
        const old = await tx
          .delete(partnerPhotos)
          .where(and(eq(partnerPhotos.profileId, profileId), eq(partnerPhotos.kind, 'cover')))
          .returning({ id: partnerPhotos.id });
        replacedId = old[0]?.id ?? null;
      } else {
        const rows = await tx
          .select({ sortOrder: partnerPhotos.sortOrder })
          .from(partnerPhotos)
          .where(and(eq(partnerPhotos.profileId, profileId), eq(partnerPhotos.kind, 'gallery')));
        if (rows.length >= maxGallery) return { status: 'full' as const };
        sortOrder = rows.reduce((n, r) => Math.max(n, r.sortOrder + 1), 0);
      }
      const [row] = await tx.insert(partnerPhotos).values({ ...photo, profileId, sortOrder }).returning();
      return { status: 'added' as const, row, replacedId };
    });
  }

  async deletePhoto(profileId: string, photoId: string): Promise<boolean> {
    const rows = await this.db
      .delete(partnerPhotos)
      .where(and(eq(partnerPhotos.id, photoId), eq(partnerPhotos.profileId, profileId)))
      .returning({ id: partnerPhotos.id });
    return rows.length > 0;
  }

  /** Counts for the admin overview. */
  async counts() {
    const [row] = await this.db
      .select({
        total: sql<number>`count(*)`.mapWith(Number),
        live: sql<number>`count(*) filter (where ${partnerProfiles.status} = 'live')`.mapWith(Number),
      })
      .from(partnerProfiles);
    return row;
  }
}
