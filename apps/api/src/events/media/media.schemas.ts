import { z } from 'zod';

/** An https link on one of the given hosts (www. is ignored). Anything else could send guests somewhere unexpected. */
const link = (what: string, hosts: string[]) =>
  z
    .string()
    .trim()
    .max(300, 'Keep the link under 300 characters')
    .refine((value) => {
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && hosts.includes(url.hostname.replace(/^www\./, ''));
      } catch {
        return false;
      }
    }, `Paste an https link from ${what}`);

const optionalLink = (what: string, hosts: string[]) =>
  z
    .union([z.literal(''), z.null(), link(what, hosts)])
    .transform((v) => (v === '' ? null : v))
    .optional();

/** Where an album can live: Google Drive or Google Photos. */
export const ALBUM_HOSTS = ['drive.google.com', 'photos.app.goo.gl', 'photos.google.com'];
/** Where a live stream can live. Only YouTube can be shown on the page itself; the others open in a new tab. */
export const STREAM_HOSTS = ['youtube.com', 'm.youtube.com', 'youtu.be', 'facebook.com', 'fb.watch', 'm.facebook.com'];

const startsAt = z
  .union([z.null(), z.iso.datetime({ offset: true, error: 'Enter a date and time' })])
  .transform((v) => (v ? new Date(v) : null))
  .optional();

/** What the photographer may set on an event that credits them. */
export const linksSchema = z.strictObject({
  albumUrl: optionalLink('Google Drive or Google Photos', ALBUM_HOSTS),
  streamUrl: optionalLink('YouTube or Facebook', STREAM_HOSTS),
  streamStartsAt: startsAt,
});
export type LinksInput = z.infer<typeof linksSchema>;

/** The host sets the same two links, and chooses what guests see. */
export const mediaSchema = z.strictObject({
  albumUrl: optionalLink('Google Drive or Google Photos', ALBUM_HOSTS),
  streamUrl: optionalLink('YouTube or Facebook', STREAM_HOSTS),
  streamStartsAt: startsAt,
  showAlbum: z.boolean().optional(),
  showStream: z.boolean().optional(),
});
export type MediaInput = z.infer<typeof mediaSchema>;
