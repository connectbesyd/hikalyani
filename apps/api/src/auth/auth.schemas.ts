import { z } from 'zod';

// Format is checked (and normalised) by normalizeEmail in the service.
const email = z.string().trim().min(3).max(254);

export const requestOtpSchema = z.strictObject({ email });
export type RequestOtp = z.infer<typeof requestOtpSchema>;

export const verifyOtpSchema = z.strictObject({
  email,
  code: z.string().trim().regex(/^\d{6}$/, 'The code has 6 digits'),
});
export type VerifyOtp = z.infer<typeof verifyOtpSchema>;
