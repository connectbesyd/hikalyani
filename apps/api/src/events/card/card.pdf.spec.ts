import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { buildCardPdf, cardGeometry, CARD_SIZE_KEYS, type CardInput } from './card.pdf.js';

const base: CardInput = {
  type: 'wedding',
  title: 'Revanth weds Athira',
  name1: 'Revanth',
  name2: 'Athira',
  welcomeLine: null,
  message: 'With the blessings of God and our elders, we invite you to share our joy.',
  replyBy: '2027-01-10',
  contactPhone: '+91 98765 43210',
  theme: 'kasavu',
  accentColor: null,
  functions: [
    { name: 'Engagement', date: '2027-01-23', startTime: '17:00', endTime: null, venueName: 'Hotel Gateway', venueAddress: 'MG Road, Kochi, Kerala 682016' },
    { name: 'Wedding', date: '2027-01-24', startTime: '10:30', endTime: '13:00', venueName: 'St. Mary’s Church', venueAddress: 'Church Road, Kottayam' },
  ],
  link: 'https://hellokalyani.com/revanth-weds-athira-24-01-27',
  photo: null,
};

const pages = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

describe('buildCardPdf', () => {
  it('makes a one-page PDF at the card size, in every standard size', async () => {
    for (const size of CARD_SIZE_KEYS) {
      const pdf = await buildCardPdf(base, size, false);
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pages(pdf)).toBe(1);
      const { pageW, pageH } = cardGeometry(size, false);
      const box = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf.toString('latin1'));
      expect(Number(box?.[1])).toBeCloseTo(pageW, 1);
      expect(Number(box?.[2])).toBeCloseTo(pageH, 1);
    }
  });

  it('adds 3 mm of bleed on every side and marks the trim box', async () => {
    const plain = cardGeometry('a5', false);
    const bled = cardGeometry('a5', true);
    expect(bled.pageW - plain.pageW).toBeCloseTo((6 * 72) / 25.4, 3);
    const pdf = await buildCardPdf(base, 'a5', true);
    expect(pdf.toString('latin1')).toContain('/TrimBox');
  });

  it('prints a photo, a long programme and a card with no names', async () => {
    const geo = cardGeometry('a5', false);
    const photo = await sharp({ create: { width: 1600, height: 1400, channels: 3, background: '#7a5c3a' } }).jpeg().toBuffer();
    const many = { ...base, photo, functions: Array.from({ length: 6 }, (_, i) => ({ ...base.functions[1], name: `Function ${i + 1}` })) };
    const pdf = await buildCardPdf(many, 'a6', false);
    expect(pages(pdf)).toBe(1);
    expect(geo.photoH).toBeGreaterThan(0);
    const bare = await buildCardPdf({ ...base, type: 'other', title: 'Invitation', name1: null, name2: null, functions: [], message: null, replyBy: null, contactPhone: null, link: null }, 'a5', false);
    expect(pages(bare)).toBe(1);
    if (process.env.CARD_OUT) {
      writeFileSync(`${process.env.CARD_OUT}/card-photo.pdf`, await buildCardPdf({ ...base, photo }, 'a5', false));
      writeFileSync(`${process.env.CARD_OUT}/card-nophoto.pdf`, await buildCardPdf(base, 'a5', false));
      writeFileSync(`${process.env.CARD_OUT}/card-many.pdf`, pdf);
      writeFileSync(`${process.env.CARD_OUT}/card-dark.pdf`, await buildCardPdf({ ...base, theme: 'temple', photo }, 'a5', true));
    }
  });
});
