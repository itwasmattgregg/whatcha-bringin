import crypto from 'crypto';

const INVITE_HASH_SECRET = process.env.INVITE_HASH_SECRET ?? '';

/** Random 6-digit code that guests type into the app. */
export function generateInviteCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Unguessable token for invite links. It is stored as `hashedCode` but is not
 * derived from the 6-digit code, which could be brute-forced.
 */
export function generateInviteToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** Link token for invites created before tokens were random. */
export function hashInviteCode(code: string): string {
  return crypto
    .createHash('sha256')
    .update(`${INVITE_HASH_SECRET}:${code}`)
    .digest('hex');
}
