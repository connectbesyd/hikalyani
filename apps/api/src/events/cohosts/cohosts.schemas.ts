import { z } from 'zod';
import { normalizeEmail } from '../../auth/email.js';

/** E10: the email address of the person to add, as they sign in with it. */
export const addCohostSchema = z.strictObject({
  email: z
    .string()
    .transform((value, ctx) => {
      const email = normalizeEmail(value);
      if (!email) ctx.addIssue({ code: 'custom', message: 'Enter a valid email address' });
      return email ?? z.NEVER;
    }),
});
export type AddCohostInput = z.infer<typeof addCohostSchema>;

export const cohostEmail = z.string().max(254).pipe(z.email());
