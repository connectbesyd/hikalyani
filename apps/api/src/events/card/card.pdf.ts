import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { cardColors } from './card.colors.js';

/** Standard invitation card sizes, in millimetres (portrait). */
export const CARD_SIZES = {
  a6: { label: 'A6', mm: [105, 148] },
  '4x6': { label: '4 x 6 in', mm: [101.6, 152.4] },
  '5x7': { label: '5 x 7 in', mm: [127, 177.8] },
  a5: { label: 'A5', mm: [148, 210] },
  a4: { label: 'A4', mm: [210, 297] },
} as const;
export type CardSize = keyof typeof CARD_SIZES;
export const CARD_SIZE_KEYS = Object.keys(CARD_SIZES) as [CardSize, ...CardSize[]];

/** Printers cut a little outside the card: 3 mm of bleed on each side. */
export const BLEED_MM = 3;
/** Pixels per inch of the photo on the card. */
export const PHOTO_DPI = 300;

const PT = 72 / 25.4;
const FONT_DIR = new URL('../../../assets/fonts/', import.meta.url);
const font = (name: string) => fileURLToPath(new URL(name, FONT_DIR));

export interface CardInput {
  type: 'wedding' | 'housewarming' | 'other';
  /** "Revanth weds Athira", "Thomas family". */
  title: string;
  name1: string | null;
  name2: string | null;
  welcomeLine: string | null;
  message: string | null;
  replyBy: string | null;
  contactPhone: string | null;
  theme: string;
  accentColor: string | null;
  functions: {
    name: string;
    date: string | null;
    startTime: string | null;
    endTime: string | null;
    venueName: string | null;
    venueAddress: string | null;
  }[];
  /** The invitation's web address, when it is published. */
  link: string | null;
  /** A JPEG cut to `cardGeometry(...).photo`, or null for a card without a photo. */
  photo: Buffer | null;
}

export interface CardGeometry {
  /** The page, bleed included, in points. */
  pageW: number;
  pageH: number;
  /** The photo area, in points; it runs into the bleed at the top and sides. */
  photoW: number;
  photoH: number;
}

export function cardGeometry(size: CardSize, bleed: boolean): CardGeometry {
  const [w, h] = CARD_SIZES[size].mm;
  const b = bleed ? BLEED_MM : 0;
  const trimW = w * PT;
  const trimH = h * PT;
  const photoH = trimH * 0.46;
  return { pageW: trimW + 2 * b * PT, pageH: trimH + 2 * b * PT, photoW: trimW + 2 * b * PT, photoH: photoH + b * PT };
}

const IST = 'Asia/Kolkata';
const longDate = (d: string) =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: IST }).format(new Date(`${d}T12:00:00+05:30`));
const shortDate = (d: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: IST }).format(new Date(`${d}T12:00:00+05:30`));

function clock(t: string): string {
  const [hh, mm] = t.split(':').map(Number);
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
}
const timeRange = (s: string | null, e: string | null) => (s ? (e ? `${clock(s)} to ${clock(e)}` : clock(s)) : null);

/** One printed invitation card, as a PDF. Text stays vector; the photo is embedded at up to 300 dpi. */
export function buildCardPdf(input: CardInput, size: CardSize, bleed: boolean): Promise<Buffer> {
  const geo = cardGeometry(size, bleed);
  const b = bleed ? BLEED_MM * PT : 0;
  const trimW = geo.pageW - 2 * b;
  const trimH = geo.pageH - 2 * b;
  const c = cardColors(input.theme, input.accentColor);
  const k = trimW / 419.5; // 1 on A5; every size and spacing scales from the width

  const doc = new PDFDocument({
    size: [geo.pageW, geo.pageH],
    margin: 0,
    info: { Title: `${input.title} · Invitation`, Author: 'Hello Kalyani', Subject: 'Invitation card' },
  });
  // Printers read the TrimBox and BleedBox to know where to cut.
  const page = doc.page as unknown as { dictionary: { data: Record<string, unknown> } };
  page.dictionary.data.TrimBox = [b, b, b + trimW, b + trimH];
  page.dictionary.data.BleedBox = [0, 0, geo.pageW, geo.pageH];

  doc.registerFont('serif', font('CormorantGaramond.ttf'));
  doc.registerFont('serif-italic', font('CormorantGaramond-Italic.ttf'));
  doc.registerFont('sans', font('Inter.ttf'));

  // The page colour, edge to edge, bleed included.
  doc.rect(0, 0, geo.pageW, geo.pageH).fill(c.bg);

  const photoBottom = geo.photoH;
  if (input.photo) {
    doc.image(input.photo, 0, 0, { width: geo.photoW, height: geo.photoH });
  } else {
    doc.rect(0, 0, geo.pageW, photoBottom).fill(c.paper);
    doc.fillColor(c.accent).opacity(0.9).font('serif-italic').fontSize(34 * k);
    doc.text(input.type === 'wedding' ? 'Save the date' : 'You are invited', b, photoBottom / 2 - 18 * k, { width: trimW, align: 'center' });
    doc.opacity(1);
  }

  const marginX = trimW * 0.1;
  const x = b + marginX;
  const width = trimW - 2 * marginX;
  const top = photoBottom + trimH * 0.045;
  const limit = b + trimH - trimH * 0.05;

  const couple = input.type === 'wedding' && input.name1 && input.name2;
  const eyebrow = (
    input.welcomeLine?.trim() ||
    (input.type === 'wedding' ? 'Together with their families' : input.type === 'housewarming' ? 'Housewarming' : 'You are warmly invited')
  ).toUpperCase();
  const message = input.message?.replace(/\s+/g, ' ').trim() ?? '';

  /**
   * One pass down the card at scale `s`: with `draw` false it only measures, so the
   * content can be shrunk until it fits, never cut off or run past the edge.
   */
  function layout(s: number, draw: boolean, count: number): number {
    let y = top;
    const unit = k * s;
    const text = (t: string, fontName: string, pt: number, color: string, opts: { gap?: number; spacing?: number; lines?: number } = {}) => {
      doc.font(fontName).fontSize(pt);
      const o = { width, align: 'center' as const, characterSpacing: opts.spacing ?? 0, lineGap: 0 };
      let h = doc.heightOfString(t, o);
      if (opts.lines) h = Math.min(h, opts.lines * doc.currentLineHeight(true));
      if (draw) {
        doc.fillColor(color);
        doc.text(t, x, y, { ...o, height: opts.lines ? opts.lines * doc.currentLineHeight(true) : undefined, ellipsis: !!opts.lines });
      }
      y += h + (opts.gap ?? 0) * unit;
    };
    const gap = (n: number) => {
      y += n * unit;
    };
    const ornament = () => {
      if (draw) {
        const cx = b + trimW / 2;
        const cy = y + 4 * unit;
        doc.lineWidth(0.5).strokeColor(c.accent);
        doc.moveTo(cx - 46 * unit, cy).lineTo(cx - 8 * unit, cy).stroke();
        doc.moveTo(cx + 8 * unit, cy).lineTo(cx + 46 * unit, cy).stroke();
        doc.save().translate(cx, cy).rotate(45).rect(-2.2 * unit, -2.2 * unit, 4.4 * unit, 4.4 * unit).fill(c.accent).restore();
      }
      y += 8 * unit;
    };
    /** Shrinks a name until it fits on one line. */
    const fitSize = (t: string, base: number, fontName: string) => {
      let pt = base * unit;
      doc.font(fontName).fontSize(pt);
      while (doc.widthOfString(t) > width && pt > 10) {
        pt -= 1;
        doc.fontSize(pt);
      }
      return pt;
    };

    text(eyebrow, 'sans', 6.4 * unit, c.muted, { gap: 9, spacing: 1.6 * unit });
    if (couple) {
      const a = input.name1!;
      const n2 = input.name2!;
      text(a, 'serif', fitSize(a, 33, 'serif'), c.ink, { gap: 2 });
      text('&', 'serif-italic', 17 * unit, c.accent, { gap: 2 });
      text(n2, 'serif', fitSize(n2, 33, 'serif'), c.ink, { gap: 6 });
    } else {
      text(input.title, 'serif', fitSize(input.title, 33, 'serif'), c.ink, { gap: 6 });
    }
    if (message) {
      text(message, 'serif-italic', 11 * unit, c.muted, { gap: 8, lines: 3 });
    }
    gap(2);
    ornament();
    gap(8);

    for (const fn of input.functions.slice(0, count)) {
      text(fn.name.toUpperCase(), 'sans', 6.4 * unit, c.accent, { gap: 3, spacing: 1.4 * unit });
      if (fn.date) text(longDate(fn.date), 'serif', 13.5 * unit, c.ink, { gap: 1 });
      const when = timeRange(fn.startTime, fn.endTime);
      if (when) text(when, 'sans', 7.6 * unit, c.muted, { gap: 2 });
      if (fn.venueName) text(fn.venueName, 'serif-italic', 11.5 * unit, c.ink, { gap: 1, lines: 2 });
      if (fn.venueAddress) text(fn.venueAddress, 'sans', 6.8 * unit, c.muted, { gap: 0, lines: 2 });
      gap(11);
    }

    if (count < input.functions.length) {
      text(`and ${input.functions.length - count} more on the invitation page`, 'serif-italic', 9 * unit, c.muted, { gap: 6 });
    }
    const foot: string[] = [];
    if (input.replyBy) foot.push(`Kindly reply by ${shortDate(input.replyBy)}`);
    if (input.contactPhone) foot.push(input.contactPhone);
    if (foot.length) text(foot.join('   ·   '), 'sans', 6.8 * unit, c.muted, { gap: 2 });
    if (input.link) text(input.link.replace(/^https?:\/\//, ''), 'sans', 6.2 * unit, c.accent, { gap: 0 });
    return y;
  }

  // Shrink everything to fit; a programme too long even at the smallest size drops its last functions.
  const scales = Array.from({ length: 14 }, (_, i) => 1 - i * 0.05);
  let count = input.functions.length;
  let scale = scales.find((s) => layout(s, false, count) <= limit);
  if (scale === undefined) {
    scale = scales[scales.length - 1];
    while (count > 1 && layout(scale, false, count) > limit) count--;
  }
  layout(scale, true, count);

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (d: Buffer) => chunks.push(d));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}
