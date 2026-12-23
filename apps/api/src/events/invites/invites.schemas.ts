import { z } from 'zod';
import { contactPhone, optionalText } from '../events.schemas.js';

/** F2: the register's suggested groups. The host may also type their own. */
export const GUEST_GROUPS = [
  "Bride's side",
  "Groom's side",
  'Relatives',
  'Friends',
  'Office',
  'Church / temple',
  'Neighbours',
] as const;

/** F3: how the host invited someone. */
export const INVITED_VIA = ['in_person', 'phone_call', 'whatsapp', 'printed_card'] as const;

export const guestId = z.uuid();
/** The event's address: lower-case words, e.g. revanth-weds-athira-24-01-27. */
export const inviteSlug = z
  .string()
  .max(120)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

const name = (what: string, max: number) =>
  z.string().trim().min(1, `Enter ${what}`).max(max, `Keep it under ${max} characters`);

/**
 * F1-F4: an entry in the invitation register. Guests have no page of their
 * own: the host sends them the event's address with a message.
 */
export const createGuestSchema = z.strictObject({
  name: name('the name', 80),
  guestGroup: optionalText(40),
  phone: contactPhone,
  people: z.int('Enter a whole number').min(1, 'At least 1').max(100, 'At most 100').optional(),
  notes: optionalText(500),
  /** The WhatsApp text sent with the link. Null: the default greeting. */
  message: optionalText(1000),
  /** F4: tick when invited; the date is recorded. */
  invited: z.boolean().optional(),
  invitedVia: z.enum(INVITED_VIA).nullable().optional(),
});
export const updateGuestSchema = createGuestSchema.partial();
export type GuestInput = z.infer<typeof updateGuestSchema>;
