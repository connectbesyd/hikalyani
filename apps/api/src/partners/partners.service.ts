import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { StorageDisk } from '@nestjs/storage';
import type { PartnerPhotoRow, PartnerProfileRow } from '../db/schema.js';
import { slugify } from '../events/invites/slug.js';
import { PHOTO_SIZES, PhotoProcessor, type PhotoSize } from '../events/photos/photo-processor.js';
import { photoKey, photoUrl } from '../events/photos/photos.service.js';
import { MAX_GALLERY, type Service } from './partners.constants.js';
import type { DirectoryQuery, PartnerProfileInput } from './partners.schemas.js';
import { EngagementRepository } from './engagement.repository.js';
import type { ReviewView } from './engagement.service.js';
import { PartnersRepository, type PartnerPhotoKind, type ProfileValues } from './partners.repository.js';

const IMMUTABLE = 'public, max-age=31536000, immutable';

export interface PartnerPhotoView {
  id: string;
  kind: PartnerPhotoKind;
  width: number;
  height: number;
  urls: Record<PhotoSize, string>;
}

/** What anyone sees on the public page. */
export interface PartnerPublicView {
  slug: string;
  studioName: string;
  ownerName: string | null;
  phone: string | null;
  district: string | null;
  areas: string | null;
  services: string[];
  about: string | null;
  packages: { name: string; price: string; details: string }[];
  videos: string[];
  instagram: string | null;
  website: string | null;
  cover: PartnerPhotoView | null;
  gallery: PartnerPhotoView[];
}

/** I8: what hosts said, on the public page. */
export interface PartnerReviewsView {
  average: number;
  count: number;
  items: ReviewView[];
}

/** The photographer's own view of their profile. */
export interface PartnerOwnView extends PartnerPublicView {
  id: string;
  /** draft: hidden from everyone but the owner; live: in the directory. */
  status: 'draft' | 'live';
}

/** A card in the directory. */
export interface PartnerCardView {
  slug: string;
  studioName: string;
  district: string | null;
  services: string[];
  cover: PartnerPhotoView | null;
  /** Average stars and how many reviews; null before the first. */
  rating: { average: number; count: number } | null;
}

@Injectable()
export class PartnersService {
  private readonly logger = new Logger(PartnersService.name);

  constructor(
    private readonly repo: PartnersRepository,
    private readonly processor: PhotoProcessor,
    private readonly disk: StorageDisk,
    private readonly engagement: EngagementRepository,
  ) {}

  /* ---------- the photographer ---------- */

  async mine(userId: string): Promise<PartnerOwnView | null> {
    const profile = await this.repo.findByOwner(userId);
    return profile ? this.ownView(profile) : null;
  }

  /** Creates the profile on first save, then updates it. */
  async save(userId: string, input: PartnerProfileInput): Promise<PartnerOwnView> {
    const values = strip(input) as ProfileValues & { studioName: string };
    const existing = await this.repo.findByOwner(userId);
    if (!existing) {
      const created = await this.repo.create(userId, await this.freeSlug(input.studioName), values);
      return this.ownView(created);
    }
    // The address follows the name while the profile is hidden; once live it stays.
    const slug =
      existing.status === 'draft' && !isSlugOf(existing.slug, slugOf(input.studioName))
        ? await this.freeSlug(input.studioName, existing.id)
        : undefined;
    return this.ownView(await this.repo.update(existing.id, { ...values, ...(slug ? { slug } : {}) }));
  }

  async addPhoto(userId: string, kind: PartnerPhotoKind, file: Buffer | undefined): Promise<PartnerPhotoView> {
    if (!file?.length) throw new BadRequestException('Choose a photo to upload.');
    const profile = await this.repo.findByOwner(userId);
    if (!profile) throw new BadRequestException('Save your studio details first, then add photos.');

    const processed = await this.processor.process(file);
    const id = randomUUID();
    await Promise.all(
      (Object.keys(PHOTO_SIZES) as PhotoSize[]).map((size) =>
        this.disk.put(photoKey(id, size), processed.files[size], { contentType: 'image/webp', cacheControl: IMMUTABLE }),
      ),
    );
    const result = await this.repo
      .addPhoto(profile.id, { id, kind, width: processed.width, height: processed.height }, MAX_GALLERY)
      .catch(async (error: unknown) => {
        await this.deleteFiles([id]);
        throw error;
      });
    if (result.status === 'full') {
      await this.deleteFiles([id]);
      throw new ConflictException(`A portfolio can have up to ${MAX_GALLERY} gallery photos.`);
    }
    if (result.replacedId) await this.deleteFiles([result.replacedId]);
    return photoView(result.row);
  }

  async deletePhoto(userId: string, photoId: string): Promise<void> {
    const profile = await this.repo.findByOwner(userId);
    if (!profile || !(await this.repo.deletePhoto(profile.id, photoId))) throw new NotFoundException('Photo not found');
    await this.deleteFiles([photoId]);
  }

  /* ---------- everyone ---------- */

  /** I9: live profiles, filtered by district, service or a word. */
  async directory(query: DirectoryQuery): Promise<PartnerCardView[]> {
    const rows = await this.repo.listLive(query);
    const photos = await this.repo.photosOf(rows.map((r) => r.id));
    const ratings = await this.engagement.ratings(rows.map((r) => r.id));
    return rows.map((r) => ({
      rating: ratings.get(r.id) ?? null,
      slug: r.slug,
      studioName: r.studioName,
      district: r.district,
      services: r.services,
      cover: coverOf(photos.filter((p) => p.profileId === r.id)),
    }));
  }

  /** I4: a live profile. Anything else is simply not found. */
  async publicProfile(slug: string): Promise<PartnerPublicView & { reviews: PartnerReviewsView }> {
    const profile = await this.repo.findBySlug(slug);
    if (!profile || profile.status !== 'live') throw new NotFoundException('This photographer page is not available.');
    const rows = await this.engagement.shownReviews(profile.id);
    const rating = (await this.engagement.ratings([profile.id])).get(profile.id);
    return {
      ...publicView(profile, await this.repo.photosOf([profile.id])),
      reviews: {
        average: rating?.average ?? 0,
        count: rating?.count ?? 0,
        items: rows.map((r) => ({ rating: r.rating, comment: r.comment, by: r.eventTitle, at: r.createdAt })),
      },
    };
  }

  /* ---------- admin ---------- */

  async adminList() {
    const rows = await this.repo.listAll();
    return rows.map(({ profile, email }) => ({
      id: profile.id,
      studioName: profile.studioName,
      slug: profile.slug,
      email,
      district: profile.district,
      status: profile.status as 'draft' | 'live',
      createdAt: profile.createdAt,
    }));
  }

  async setStatus(id: string, status: 'draft' | 'live') {
    const row = await this.repo.setStatus(id, status);
    if (!row) throw new NotFoundException('Profile not found');
    return { id: row.id, status: row.status as 'draft' | 'live' };
  }

  counts() {
    return this.repo.counts();
  }

  /* ---------- helpers ---------- */

  private async ownView(profile: PartnerProfileRow): Promise<PartnerOwnView> {
    const view = publicView(profile, await this.repo.photosOf([profile.id]));
    return { ...view, id: profile.id, status: profile.status as 'draft' | 'live' };
  }

  private async freeSlug(studioName: string, exceptProfileId?: string): Promise<string> {
    const base = slugOf(studioName);
    let slug = base;
    for (let n = 2; await this.repo.slugTaken(slug, exceptProfileId); n++) slug = `${base}-${n}`;
    return slug;
  }

  private async deleteFiles(ids: string[]): Promise<void> {
    const keys = ids.flatMap((id) => (Object.keys(PHOTO_SIZES) as PhotoSize[]).map((size) => photoKey(id, size)));
    await this.disk.delete(keys).catch((error: unknown) => {
      this.logger.error(`Could not delete files of photos ${ids.join(', ')}`, error as Error);
    });
  }
}

const slugOf = (name: string) => slugify(name) || 'photographer';
const isSlugOf = (slug: string, base: string) => slug === base || new RegExp(`^${base}-\\d+$`).test(slug);

/** Drops undefined, so a save changes only what it sends. */
function strip<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

const photoView = (row: PartnerPhotoRow): PartnerPhotoView => ({
  id: row.id,
  kind: row.kind as PartnerPhotoKind,
  width: row.width,
  height: row.height,
  urls: { sm: photoUrl(row.id, 'sm'), md: photoUrl(row.id, 'md'), lg: photoUrl(row.id, 'lg') },
});

const coverOf = (photos: PartnerPhotoRow[]) => {
  const cover = photos.find((p) => p.kind === 'cover') ?? photos.find((p) => p.kind === 'gallery');
  return cover ? photoView(cover) : null;
};

function publicView(profile: PartnerProfileRow, photos: PartnerPhotoRow[]): PartnerPublicView {
  return {
    slug: profile.slug,
    studioName: profile.studioName,
    ownerName: profile.ownerName,
    phone: profile.phone,
    district: profile.district,
    areas: profile.areas,
    services: profile.services as Service[],
    about: profile.about,
    packages: profile.packages,
    videos: profile.videos,
    instagram: profile.instagram,
    website: profile.website,
    cover: photos.find((p) => p.kind === 'cover') ? photoView(photos.find((p) => p.kind === 'cover')!) : null,
    gallery: photos.filter((p) => p.kind === 'gallery').map(photoView),
  };
}
