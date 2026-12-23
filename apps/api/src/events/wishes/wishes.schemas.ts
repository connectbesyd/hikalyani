import { z } from 'zod';

/** G4: no links in a wish: they are what spam is made of. */
const noLinks = (text: string) => !/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|in|net|org|co|ly|xyz|info)\b)/i.test(text);

/** G1: what a guest sends. `website` is a honeypot: people never see it, bots fill it in. */
export const wishSchema = z.strictObject({
  name: z.string().trim().min(1, 'Please tell us your name').max(80, 'Keep it under 80 characters'),
  message: z
    .string()
    .trim()
    .min(1, 'Please write your wish')
    .max(500, 'Keep it under 500 characters')
    .refine(noLinks, 'Please leave out web links'),
  website: z.string().max(200).optional(),
});
export type WishInput = z.infer<typeof wishSchema>;

/** G3: show a wish on the wall, or take it off. */
export const reviewWishSchema = z.strictObject({ approved: z.boolean() });
export type ReviewWishInput = z.infer<typeof reviewWishSchema>;
