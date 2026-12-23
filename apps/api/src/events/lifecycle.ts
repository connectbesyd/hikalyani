import { todayInIndia } from '../common/today.js';

/** The guest page stays open this many days after the last function, for late wishes and the album. */
export const OPEN_DAYS_AFTER_EVENT = 30;
/** Photos are kept this many days after the page closes, so the host can save them. Then they are deleted. */
export const PHOTO_DAYS_AFTER_CLOSE = 30;

/** An event's life after its date: when the guest page closes and when its photos go. Dates are YYYY-MM-DD, India time. */
export interface EventLifecycle {
  /** The last function's date; null while no function has a date (then nothing ever closes). */
  lastDate: string | null;
  /** The last day guests can open the page. */
  closesOn: string | null;
  /** The day the photos are deleted. */
  photosDeleteOn: string | null;
  /** Guests can no longer open the page, reply or leave wishes. */
  closed: boolean;
  /** The photos are due for deletion (or deleted): no new ones are kept. */
  photosDue: boolean;
}

export const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export function lifecycleOf(functions: readonly { date: string | null }[], now = new Date()): EventLifecycle {
  const dates = functions.map((f) => f.date).filter((d): d is string => !!d).sort();
  const lastDate = dates.at(-1) ?? null;
  if (!lastDate) return { lastDate: null, closesOn: null, photosDeleteOn: null, closed: false, photosDue: false };
  const today = todayInIndia(now);
  const closesOn = addDays(lastDate, OPEN_DAYS_AFTER_EVENT);
  const photosDeleteOn = addDays(closesOn, PHOTO_DAYS_AFTER_CLOSE);
  return { lastDate, closesOn, photosDeleteOn, closed: today > closesOn, photosDue: today >= photosDeleteOn };
}
