import { z } from 'zod';

/**
 * Normalize a phone number to E.164 (e.g. +16129875559). Bare 10-digit numbers
 * are assumed to be US/Canada.
 */
export function normalizePhoneNumber(phoneNumber: string): string {
  const cleaned = phoneNumber.replace(/[^\d+]/g, '');

  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  if (/^\d{10}$/.test(cleaned)) {
    return `+1${cleaned}`;
  }
  if (/^\d{11,}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return cleaned;
}

/** Accepts any common phone formatting and outputs E.164. */
export const phoneNumberSchema = z
  .string()
  .max(40)
  .transform(normalizePhoneNumber)
  .pipe(z.string().regex(/^\+[1-9]\d{6,14}$/, 'Invalid phone number format'));
