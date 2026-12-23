import { Inject, Injectable } from '@nestjs/common';
import { StorageDisk } from '@nestjs/storage';
import sharp from 'sharp';
import { APP_CONFIG, type AppConfig } from '../../config.js';
import { EventsService } from '../events.service.js';
import { PhotosRepository } from '../photos/photos.repository.js';
import { photoKey } from '../photos/photos.service.js';
import { InvitesService } from '../invites/invites.service.js';
import { buildCardPdf, cardGeometry, PHOTO_DPI, type CardSize } from './card.pdf.js';

@Injectable()
export class CardService {
  constructor(
    private readonly events: EventsService,
    private readonly photos: PhotosRepository,
    private readonly invites: InvitesService,
    private readonly disk: StorageDisk,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** The invitation as a printable card PDF, for a host or co-host. A draft can be printed too. */
  async pdf(userId: string, eventId: string, size: CardSize, bleed: boolean): Promise<{ file: Buffer; name: string }> {
    const event = await this.events.get(userId, eventId); // 404 unless the user can edit it
    const geo = cardGeometry(size, bleed);

    let photo: Buffer | null = null;
    const hero = (await this.photos.forEvent(eventId)).find((p) => p.kind === 'hero');
    if (hero) {
      try {
        photo = await cropTo(await readAll(this.disk, photoKey(hero.id, 'lg')), geo.photoW / geo.photoH, Math.round((geo.photoW / 72) * PHOTO_DPI), hero.focalX, hero.focalY);
      } catch {
        photo = null; // the file is missing: print the card without a photo rather than fail
      }
    }

    const path = event.status === 'published' ? (await this.invites.link(userId, eventId)).path : null;
    const file = await buildCardPdf(
      {
        type: event.type,
        title: event.title,
        name1: event.name1,
        name2: event.name2,
        welcomeLine: event.welcomeLine,
        message: event.message,
        replyBy: event.replyBy,
        contactPhone: event.contactPhone,
        theme: event.theme,
        accentColor: event.accentColor,
        functions: event.functions,
        link: path ? `${this.config.webOrigin.replace(/\/$/, '')}${path}` : null,
        photo,
      },
      size,
      bleed,
    );
    const base = event.title.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'invitation';
    return { file, name: `${base}-card-${size}${bleed ? '-bleed' : ''}.pdf` };
  }
}

async function readAll(disk: StorageDisk, key: string): Promise<Buffer> {
  const download = await disk.get(key);
  const chunks: Buffer[] = [];
  for await (const chunk of download.body) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}

/** Cuts the picture to the card's shape around its focus point, at the sharpest size the original allows. */
async function cropTo(input: Buffer, ratio: number, maxWidth: number, focalX: number, focalY: number): Promise<Buffer> {
  const { width = 0, height = 0 } = await sharp(input).metadata();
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
    .resize({ width: Math.min(maxWidth, cropW), withoutEnlargement: true })
    .jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: '4:4:4' })
    .toBuffer();
}
