import sharp from 'sharp';
import { PhotoProcessor } from './photo-processor.js';

/** A plain test photo: `width`×`height`, optionally with EXIF orientation and camera/GPS-like metadata. */
async function photo(width: number, height: number, options: { orientation?: number; format?: 'jpeg' | 'png' } = {}) {
  let img = sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } });
  if (options.orientation) {
    // Camera details in EXIF, and the rotation flag (sharp sets that one through withMetadata).
    img = img
      .withExif({ IFD0: { Make: 'TestPhone', Model: 'Camera 1' } })
      .withMetadata({ orientation: options.orientation });
  }
  return options.format === 'png' ? img.png().toBuffer() : img.jpeg().toBuffer();
}

describe('PhotoProcessor (C7)', () => {
  const processor = new PhotoProcessor();

  it('makes three WebP sizes, never wider than the original', async () => {
    const out = await processor.process(await photo(3000, 2000));
    expect(out).toMatchObject({ width: 3000, height: 2000 });
    for (const [size, width] of [['sm', 480], ['md', 1200], ['lg', 2048]] as const) {
      const meta = await sharp(out.files[size]).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(width);
    }

    const small = await processor.process(await photo(800, 600, { format: 'png' }));
    expect((await sharp(small.files.lg).metadata()).width).toBe(800); // not enlarged
  });

  it('turns phone photos upright and drops their metadata', async () => {
    // Orientation 6: stored landscape, shown portrait.
    const out = await processor.process(await photo(1600, 1200, { orientation: 6 }));
    expect(out).toMatchObject({ width: 1200, height: 1600 });
    const meta = await sharp(out.files.md).metadata();
    expect(meta.height! > meta.width!).toBe(true);
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  it('rejects files that are not JPG, PNG or WebP photos', async () => {
    await expect(processor.process(Buffer.from('not an image at all'))).rejects.toMatchObject({ status: 415 });
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } })
      .gif()
      .toBuffer();
    await expect(processor.process(gif)).rejects.toMatchObject({ status: 415 });
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>');
    await expect(processor.process(svg)).rejects.toMatchObject({ status: 415 });
  });
});
