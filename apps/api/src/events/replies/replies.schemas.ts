import { z } from 'zod';

export const MEALS = ['veg', 'non_veg'] as const;

/** How many are coming: at least one adult (the person replying); children are optional. */
const adults = z.int('Enter a whole number').min(1, 'At least 1 adult').max(20, 'At most 20');
const children = z.int('Enter a whole number').min(0, 'Enter 0 or more').max(20, 'At most 20');

/** D4: what a guest sends. `website` is a honeypot: people never see it, bots fill it in. */
export const replySchema = z
  .strictObject({
    name: z.string().trim().min(1, 'Please tell us your name').max(120, 'Keep it under 120 characters'),
    attending: z.boolean({ error: 'Please choose Yes or No' }),
    meal: z.enum(MEALS, { error: 'Please choose Veg or Non-veg' }).nullable().optional(),
    adults: adults.optional(),
    children: children.optional(),
    website: z.string().max(200).optional(),
    /** Kept by the guest's browser: sending again with the same key replaces the earlier reply. */
    replyKey: z.string().min(16).max(64).regex(/^[\w-]+$/).optional(),
  })
  .refine((r) => !r.attending || !!r.meal, { path: ['meal'], message: 'Please choose Veg or Non-veg' });
export type ReplyInput = z.infer<typeof replySchema>;

const name = z.string().trim().min(1, 'Enter a name').max(120, 'Keep it under 120 characters');
const meal = z.enum(MEALS, { error: 'Choose Veg or Non-veg' }).nullable().optional();

/** E2: a reply the host adds by hand (a guest who answered by phone or in person). */
export const hostReplySchema = z
  .strictObject({ name, attending: z.boolean({ error: 'Choose Yes or No' }), meal, adults: adults.optional(), children: children.optional() })
  .refine((r) => !r.attending || !!r.meal, { path: ['meal'], message: 'Choose Veg or Non-veg' });
export type HostReplyInput = z.infer<typeof hostReplySchema>;

/** E2: changes to a reply; what is not sent stays. */
export const editReplySchema = z.strictObject({
  name: name.optional(),
  attending: z.boolean().optional(),
  meal,
  adults: adults.optional(),
  children: children.optional(),
});
export type EditReplyInput = z.infer<typeof editReplySchema>;
