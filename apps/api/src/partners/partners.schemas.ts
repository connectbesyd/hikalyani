import { z } from 'zod';
import { contactPhone, optionalText } from '../events/events.schemas.js';
import { DISTRICTS, MAX_PACKAGES, MAX_VIDEOS, SERVICES } from './partners.constants.js';

/** An https link on one of the given hosts (www. is ignored). Anything else could send visitors somewhere unexpected. */
const siteUrl = (what: string, hosts: string[]) =>
  z
    .string()
    .trim()
    .max(200, 'Keep the link under 200 characters')
    .refine((value) => {
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && hosts.includes(url.hostname.replace(/^www\./, ''));
      } catch {
        return false;
      }
    }, `Paste an https link from ${what}`);

const nullableUrl = (what: string, hosts: string[]) =>
  z
    .union([z.literal(''), z.null(), siteUrl(what, hosts)])
    .transform((v) => (v === '' ? null : v))
    .optional();

/** A website may be any https address. */
const website = z
  .union([
    z.literal(''),
    z.null(),
    z
      .string()
      .trim()
      .max(200)
      .refine((v) => {
        try {
          return new URL(v).protocol === 'https:';
        } catch {
          return false;
        }
      }, 'Paste a link starting with https://'),
  ])
  .transform((v) => (v === '' ? null : v))
  .optional();

export const YOUTUBE_HOSTS = ['youtube.com', 'm.youtube.com', 'youtu.be'];

const packageSchema = z.strictObject({
  name: z.string().trim().min(1, 'Name the package').max(60),
  price: z.string().trim().max(40).default(''),
  details: z.string().trim().max(300).default(''),
});

/** What a photographer fills in about their studio. */
export const partnerProfileSchema = z.strictObject({
  studioName: z.string().trim().min(2, 'Enter the studio name').max(80, 'Keep it under 80 characters'),
  ownerName: optionalText(80),
  phone: contactPhone,
  district: z.enum(DISTRICTS, { error: 'Choose a district' }).nullable().optional(),
  areas: optionalText(200),
  services: z
    .array(z.enum(SERVICES))
    .max(SERVICES.length)
    .refine((a) => new Set(a).size === a.length, 'List each service once')
    .optional(),
  about: optionalText(1500),
  packages: z.array(packageSchema).max(MAX_PACKAGES, `At most ${MAX_PACKAGES} packages`).optional(),
  videos: z.array(siteUrl('YouTube', YOUTUBE_HOSTS)).max(MAX_VIDEOS, `At most ${MAX_VIDEOS} videos`).optional(),
  instagram: nullableUrl('Instagram', ['instagram.com']),
  website,
});
export type PartnerProfileInput = z.infer<typeof partnerProfileSchema>;

export const partnerSlug = z
  .string()
  .max(120)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const photoKindSchema = z.strictObject({ kind: z.enum(['cover', 'gallery']) });

export const directoryQuery = z.object({
  district: z.enum(DISTRICTS).optional(),
  service: z.enum(SERVICES).optional(),
  q: z.string().trim().max(60).optional(),
});
export type DirectoryQuery = z.infer<typeof directoryQuery>;

/** I6: what a family sends. `website` is a honeypot: people never see it, bots fill it in. */
export const enquirySchema = z.strictObject({
  name: z.string().trim().min(1, 'Please tell us your name').max(80, 'Keep it under 80 characters'),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s-]{8,20}$/, 'Enter a phone number the photographer can call or WhatsApp'),
  message: z.string().trim().min(1, 'Please write a message').max(1000, 'Keep it under 1000 characters'),
  eventDate: z
    .union([z.literal(''), z.null(), z.iso.date('Enter a date')])
    .transform((v) => (v ? v : null))
    .optional(),
  website: z.string().max(200).optional(),
});
export type EnquiryInput = z.infer<typeof enquirySchema>;

export const enquiryStatusSchema = z.strictObject({ status: z.enum(['new', 'read']) });
export type EnquiryStatusInput = z.infer<typeof enquiryStatusSchema>;

/** D14: the host names a photographer by the address of their page. */
export const creditSchema = z.strictObject({ slug: partnerSlug });
export type CreditInput = z.infer<typeof creditSchema>;

/** I8: a review: stars, and what they say. */
export const reviewSchema = z.strictObject({
  rating: z.int('Choose 1 to 5 stars').min(1, 'Choose 1 to 5 stars').max(5, 'Choose 1 to 5 stars'),
  comment: optionalText(600),
});
export type ReviewInput = z.infer<typeof reviewSchema>;
