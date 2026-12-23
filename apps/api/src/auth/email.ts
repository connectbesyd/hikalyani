import { z } from 'zod';

const emailSchema = z.email().max(254);

/**
 * Normalises an email address for use as the account identifier: trimmed and
 * lower-cased, so Anu@Gmail.com and anu@gmail.com are one account. Returns
 * null for anything that isn't an email address.
 */
export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return emailSchema.safeParse(email).success ? email : null;
}

/** anu.thomas@gmail.com → an…@gmail.com, for logs. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}…@${domain}`;
}
