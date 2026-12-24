import { ObjectId } from 'mongodb';

/** Parse a 24-character hex id, or return null if it isn't one. */
export function parseObjectId(value: unknown): ObjectId | null {
  return typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value)
    ? new ObjectId(value)
    : null;
}
