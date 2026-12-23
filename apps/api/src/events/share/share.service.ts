import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { StorageDisk } from '@nestjs/storage';
import sharp from 'sharp';
import { APP_CONFIG, type AppConfig } from '../../config.js';
import { summary } from '../events.service.js';
import { InvitesRepository } from '../invites/invites.repository.js';
import { photoKey } from '../photos/photos.service.js';
import { PhotosRepository } from '../photos/photos.repository.js';
import { assertGuestCanOpen } from '../public-access.js';
import { cardLines, fitSize } from './share.layout.js';

/** What a link preview needs: the tags WhatsApp, Telegram and others read from the page. */
export interface ShareMeta {
  title: string;
  description: string;
  /** The page's own address. */
  url: string;
  /** A 1200x630 picture for the preview card. */
  image: string;
}

export const SHARE_WIDTH = 1200;
export const SHARE_HEIGHT = 630;
const DESCRIPTION_MAX = 200;

const NOT_AVAILABLE = 'This invitation is not available.';
const IST = 'Asia/Kolkata';

@Injectable()
export class ShareService {
  constructor(
    private readonly invites: InvitesRepository,
    private readonly photos: PhotosRepository,
    private readonly disk: StorageDisk,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** The preview details of a published invitation. A draft or unknown address is simply not found: nothing leaks before publishing. */
  async meta(slug: string): Promise<ShareMeta> {
    const found = await this.invites.findBySlug(slug);
    assertGuestCanOpen(found);
    const { event, functions } = found;
    const { title } = summary(event);
    const origin = this.config.webOrigin.replace(/\/$/, '');

    const first = [...functions].filter((f) => f.date).sort((a, b) => (a.date! < b.date! ? -1 : 1))[0];
    const when = first?.date ? longDate(first.date) : null;
    const where = first?.venueName ?? first?.venueAddress ?? null;
    const message = (event.message ?? '').replace(/\s+/g, ' ').trim();
    const lead = [when, where].filter(Boolean).join(' · ');
    const description = clip([lead, message || 'You are warmly invited. Please open the invitation and let us know if you can come.'].filter(Boolean).join('. '), DESCRIPTION_MAX);

    return {
      title: `${title} · You are invited`,
      description,
      url: `${origin}/${slug}`,
      image: `${origin}/api/invites/${slug}/share-image.jpg`,
    };
  }

  /**
   * The preview picture: the main photo cropped to 1200x630 around its focus point, or,
   * with no photo yet, a card with the names. JPEG, since every chat app reads it.
   */
  async image(slug: string): Promise<Buffer> {
    const found = await this.invites.findBySlug(slug);
    assertGuestCanOpen(found);
    const { event, functions } = found;

    const hero = (await this.photos.forEvent(event.id)).find((p) => p.kind === 'hero');
    if (hero) {
      try {
        const original = await readAll(this.disk, photoKey(hero.id, 'lg'));
        return await cropToCard(original, hero.focalX, hero.focalY);
      } catch {
        // The file is missing: fall back to the names card rather than a broken preview.
      }
    }
    const first = functions.map((f) => f.date).filter((d): d is string => !!d).sort()[0];
    return namesCard(summary(event).title, first ? longDate(first) : null);
  }
}

/** "Sunday, 24 January 2027" for a YYYY-MM-DD date. */
function longDate(date: string): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: IST }).format(
    new Date(`${date}T12:00:00+05:30`),
  );
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

async function readAll(disk: StorageDisk, key: string): Promise<Buffer> {
  const download = await disk.get(key);
  const chunks: Buffer[] = [];
  for await (const chunk of download.body) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}

/** Crops to the card's shape, keeping the focus point (0..1 from the left and top) in view. */
async function cropToCard(input: Buffer, focalX: number, focalY: number): Promise<Buffer> {
  const { width = 0, height = 0 } = await sharp(input).metadata();
  const ratio = SHARE_WIDTH / SHARE_HEIGHT;
  let cropW = width;
  let cropH = Math.round(width / ratio);
  if (cropH > height) {
    cropH = height;
    cropW = Math.round(height * ratio);
  }
  const left = Math.min(Math.max(Math.round(focalX * width - cropW / 2), 0), width - cropW);
  const top = Math.min(Math.max(Math.round(focalY * height - cropH / 2), 0), height - cropH);
  return sharp(input)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(SHARE_WIDTH, SHARE_HEIGHT)
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** The brand card: names in gold on forest green. */
function namesCard(title: string, date: string | null): Promise<Buffer> {
  const lines = cardLines(title);
  // "weds" is a small joining word; every other line is as big as fits across the card.
  const sizes = lines.map((line) => (line === 'weds' && lines.length === 3 ? 44 : fitSize(line, lines.length > 1 ? 92 : 104)));
  const gap = 16;
  const total = sizes.reduce((n, size) => n + size, 0) + gap * (lines.length - 1);
  let y = 315 - total / 2;
  const text = lines
    .map((line, i) => {
      y += sizes[i];
      const baseline = y - sizes[i] * 0.2;
      y += gap;
      const joiner = line === 'weds' && lines.length === 3;
      return `<text x="600" y="${Math.round(baseline)}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${sizes[i]}" font-style="${joiner ? 'italic' : 'normal'}" fill="#E3C77E">${xml(line)}</text>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_WIDTH}" height="${SHARE_HEIGHT}" viewBox="0 0 ${SHARE_WIDTH} ${SHARE_HEIGHT}">
    <rect width="100%" height="100%" fill="#0A3029"/>
    <rect x="28" y="28" width="${SHARE_WIDTH - 56}" height="${SHARE_HEIGHT - 56}" fill="none" stroke="#C9A24A" stroke-width="3"/>
    ${text}
    ${date ? `<text x="600" y="565" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#F5E6B8">${xml(date)}</text>` : ''}
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}
