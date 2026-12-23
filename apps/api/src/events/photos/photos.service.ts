import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { StorageDisk } from '@nestjs/storage';
import type { EventPhotoRow } from '../../db/schema.js';
import { PHOTO_SIZES, PhotoProcessor, type PhotoSize } from './photo-processor.js';
import { lifecycleOf } from '../lifecycle.js';
import { PhotosRepository, type PhotoKind } from './photos.repository.js';

/** C7: how many gallery photos an event can have (plans may change this later, J5). */
export const MAX_GALLERY_PHOTOS = 30;
/** A photo's files never change (a new photo gets a new id), so caches may keep them for good. */
const IMMUTABLE = 'public, max-age=31536000, immutable';

export interface PhotoView {
  id: string;
  kind: PhotoKind;
  width: number;
  height: number;
  focalX: number;
  focalY: number;
  urls: Record<PhotoSize, string>;
}

export interface EventPhotosView {
  hero: PhotoView | null;
  gallery: PhotoView[];
}

export const photoKey = (id: string, size: PhotoSize) => `photos/${id}/${size}.webp`;
export const photoUrl = (id: string, size: PhotoSize) => `/api/photos/${id}/${size}.webp`;

const NOT_FOUND = 'Photo not found';

@Injectable()
export class PhotosService {
  private readonly logger = new Logger(PhotosService.name);

  constructor(
    private readonly repo: PhotosRepository,
    private readonly processor: PhotoProcessor,
    private readonly disk: StorageDisk,
  ) {}

  async forEvent(eventId: string): Promise<EventPhotosView> {
    const rows = await this.repo.forEvent(eventId);
    const hero = rows.find((r) => r.kind === 'hero');
    return { hero: hero ? toView(hero) : null, gallery: rows.filter((r) => r.kind === 'gallery').map(toView) };
  }

  async upload(ownerId: string, eventId: string, kind: PhotoKind, file: Buffer | undefined): Promise<PhotoView> {
    if (!file?.length) throw new BadRequestException('Choose a photo to upload.');
    // Check ownership before the work of resizing.
    if (!(await this.repo.ownsEvent(ownerId, eventId))) throw new NotFoundException('Event not found');
    // Long after the celebration the photos are deleted, so new ones would not be kept either.
    if (lifecycleOf(await this.repo.functionDates(eventId)).photosDue) {
      throw new ConflictException('This celebration ended a while ago, and its photos are no longer kept.');
    }

    const processed = await this.processor.process(file);
    const id = randomUUID();

    // Files first, then the row: a row never points at missing files.
    await Promise.all(
      (Object.keys(PHOTO_SIZES) as PhotoSize[]).map((size) =>
        this.disk.put(photoKey(id, size), processed.files[size], { contentType: 'image/webp', cacheControl: IMMUTABLE }),
      ),
    );

    const result = await this.repo
      .add(ownerId, { id, eventId, kind, width: processed.width, height: processed.height }, MAX_GALLERY_PHOTOS)
      .catch(async (error: unknown) => {
        await this.deleteFiles([id]);
        throw error;
      });

    if (result.status !== 'added') {
      await this.deleteFiles([id]);
      if (result.status === 'not-found') throw new NotFoundException('Event not found');
      throw new ConflictException(`An event can have up to ${MAX_GALLERY_PHOTOS} gallery photos.`);
    }
    if (result.replacedId) await this.deleteFiles([result.replacedId]);
    return toView(result.row);
  }

  /** C8: the point to keep in view when the photo is cropped for phones or computers. */
  async setFocus(ownerId: string, eventId: string, photoId: string, focalX: number, focalY: number) {
    const row = await this.repo.setFocus(ownerId, eventId, photoId, focalX, focalY);
    if (!row) throw new NotFoundException(NOT_FOUND);
    return toView(row);
  }

  async delete(ownerId: string, eventId: string, photoId: string): Promise<void> {
    if (!(await this.repo.delete(ownerId, eventId, photoId))) throw new NotFoundException(NOT_FOUND);
    await this.deleteFiles([photoId]);
  }

  async reorderGallery(ownerId: string, eventId: string, ids: string[]): Promise<EventPhotosView> {
    const result = await this.repo.reorderGallery(ownerId, eventId, ids);
    if (result === 'not-found') throw new NotFoundException('Event not found');
    if (result === 'mismatch') throw new BadRequestException('List every gallery photo of the event exactly once.');
    return this.forEvent(eventId);
  }

  idsForEvent(eventId: string): Promise<string[]> {
    return this.repo.idsForEvent(eventId);
  }

  /** Removes the files of photos whose rows are gone. A failure is logged, not thrown: the row is already deleted. */
  async deleteFiles(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const keys = ids.flatMap((id) => (Object.keys(PHOTO_SIZES) as PhotoSize[]).map((size) => photoKey(id, size)));
    await this.disk.delete(keys).catch((error: unknown) => {
      this.logger.error(`Could not delete files of photos ${ids.join(', ')}`, error as Error);
    });
  }
}

function toView(row: EventPhotoRow): PhotoView {
  return {
    id: row.id,
    kind: row.kind as PhotoKind,
    width: row.width,
    height: row.height,
    focalX: row.focalX,
    focalY: row.focalY,
    urls: { sm: photoUrl(row.id, 'sm'), md: photoUrl(row.id, 'md'), lg: photoUrl(row.id, 'lg') },
  };
}
