import { z } from 'zod';
import { TEMPLATE_KEYS, THEMES } from './design.js';
import { EVENT_TYPE_KEYS, WEDDING_FUNCTION_KEYS } from './event-types.js';

/**
 * Optional text the builder autosaves: trimmed, and an empty field is
 * stored as null. `null` clears it too.
 */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .nullable()
    .transform((v) => (v ? v : null))
    .optional();

/** YYYY-MM-DD that is a real calendar date. */
const isoDate = z.iso.date('Use a valid date').nullable().optional();

/** HH:MM, 24-hour. */
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a valid time')
  .nullable()
  .optional();

const GOOGLE_MAPS_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'maps.google.com', 'www.google.com', 'google.com', 'g.co'];

/** C5: only a Google Maps link, so the page can show "Get directions" safely. */
export const mapsUrl = z
  .string()
  .trim()
  .transform((v) => v || null)
  .refine((v) => v === null || isGoogleMapsUrl(v), 'Paste a Google Maps link (maps.app.goo.gl/… or google.com/maps/…)')
  .nullable()
  .optional();

export function isGoogleMapsUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || !GOOGLE_MAPS_HOSTS.includes(url.hostname)) return false;
  if (url.hostname === 'goo.gl') return url.pathname.startsWith('/maps');
  if (url.hostname.endsWith('google.com') && url.hostname !== 'maps.google.com') return url.pathname.startsWith('/maps');
  return true;
}

/** Phone number shown on the invitation for guests to call. */
export const contactPhone = z
  .string()
  .trim()
  .max(20)
  .regex(/^$|^\+?[\d\s-]{6,20}$/, 'Use digits, spaces and an optional +')
  .nullable()
  .transform((v) => (v ? v : null))
  .optional();

export const eventId = z.uuid();
export const functionId = z.uuid();

export const createEventSchema = z
  .strictObject({
    type: z.enum(EVENT_TYPE_KEYS),
    /** Wedding only: which functions to start with. Defaults to the wedding itself. */
    functions: z
      .array(z.enum(WEDDING_FUNCTION_KEYS))
      .min(1, 'Choose at least one function')
      .max(WEDDING_FUNCTION_KEYS.length)
      .refine((a) => new Set(a).size === a.length, 'Choose each function once')
      .optional(),
  })
  .refine((v) => !v.functions || v.type === 'wedding', {
    path: ['functions'],
    message: 'Only a wedding has functions to choose',
  });
export type CreateEvent = z.infer<typeof createEventSchema>;

export const updateEventSchema = z.strictObject({
  type: z.enum(EVENT_TYPE_KEYS).optional(),
  name1: optionalText(60),
  name2: optionalText(60),
  welcomeLine: optionalText(120),
  message: optionalText(1000),
  replyBy: isoDate,
  contactPhone,
  template: z.enum(TEMPLATE_KEYS).optional(),
  theme: z.enum(THEMES).optional(),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #9a6b12')
    .transform((v) => v.toLowerCase())
    .nullable()
    .optional(),
  showCountdown: z.boolean().optional(),
  showGallery: z.boolean().optional(),
  showWishes: z.boolean().optional(),
  showStream: z.boolean().optional(),
});
export type UpdateEvent = z.infer<typeof updateEventSchema>;

export const createFunctionSchema = z.strictObject({
  name: z.string().trim().min(1, 'Give the function a name').max(60).optional(),
});
export type CreateFunction = z.infer<typeof createFunctionSchema>;

export const updateFunctionSchema = z.strictObject({
  name: z.string().trim().min(1, 'Give the function a name').max(60).optional(),
  date: isoDate,
  startTime: time,
  endTime: time,
  venueName: optionalText(120),
  venueAddress: optionalText(300),
  mapsUrl,
});
export type UpdateFunction = z.infer<typeof updateFunctionSchema>;
