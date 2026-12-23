import { Injectable, UnsupportedMediaTypeException } from '@nestjs/common';
import sharp, { type Metadata } from 'sharp';

/** The sizes every photo is stored in (N3): widths in pixels. */
export const PHOTO_SIZES = { sm: 480, md: 1200, lg: 2048 } as const;
export type PhotoSize = keyof typeof PHOTO_SIZES;

export interface ProcessedPhoto {
  /** Size of the upright original, in pixels. */
  width: number;
  height: number;
  files: Record<PhotoSize, Buffer>;
}

const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp']);
/** Larger than any phone camera (≈50 MP); guards against decompression bombs. */
const MAX_PIXELS = 60_000_000;

/**
 * C7: compresses and resizes an uploaded photo. The format is read from the
 * file itself, not from what the browser claims. The output is rotated
 * upright and carries no metadata, so the location and camera details in a
 * phone photo's EXIF never reach guests.
 */
@Injectable()
export class PhotoProcessor {
  async process(input: Buffer): Promise<ProcessedPhoto> {
    let meta: Metadata;
    try {
      meta = await sharp(input, { limitInputPixels: MAX_PIXELS }).metadata();
    } catch {
      throw unsupported();
    }
    if (!meta.format || !ACCEPTED_FORMATS.has(meta.format) || !meta.width || !meta.height) throw unsupported();

    // EXIF orientations 5-8 are rotated a quarter turn: width and height swap.
    const turned = (meta.orientation ?? 1) >= 5;
    const width = turned ? meta.height : meta.width;
    const height = turned ? meta.width : meta.height;

    const upright = sharp(input, { limitInputPixels: MAX_PIXELS }).rotate(); // applies EXIF orientation
    const entries = await Promise.all(
      (Object.entries(PHOTO_SIZES) as [PhotoSize, number][]).map(async ([size, w]) => {
        const file = await upright
          .clone()
          .resize({ width: w, withoutEnlargement: true })
          .webp({ quality: 80 }) // sharp writes no metadata unless asked to
          .toBuffer();
        return [size, file] as const;
      }),
    );
    return { width, height, files: Object.fromEntries(entries) as Record<PhotoSize, Buffer> };
  }
}

function unsupported() {
  return new UnsupportedMediaTypeException('Upload a photo in JPG, PNG or WebP format.');
}
