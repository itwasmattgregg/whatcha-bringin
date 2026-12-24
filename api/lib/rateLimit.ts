import type { NextApiRequest, NextApiResponse } from 'next';
import { MongoServerError } from 'mongodb';
import { getDb } from './db';

export const RateLimitCollection = 'rateLimits';

interface RateLimitDoc {
  _id: string;
  count: number;
  expiresAt: Date;
}

let ttlIndex: Promise<unknown> | undefined;

export function getClientIp(req: NextApiRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
    ?.split(',')[0]
    .trim();
  return first || req.socket?.remoteAddress || 'unknown';
}

/**
 * Fixed-window limiter. Counters live in MongoDB because serverless instances
 * don't share memory. Returns true while the caller is within the limit.
 */
export async function withinRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const db = await getDb();
  const collection = db.collection<RateLimitDoc>(RateLimitCollection);

  ttlIndex ??= collection
    .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    .catch((error) => {
      ttlIndex = undefined;
      console.error('Failed to create rate limit TTL index:', error);
    });
  await ttlIndex;

  const windowMs = windowSeconds * 1000;
  const windowIndex = Math.floor(Date.now() / windowMs);
  const increment = () =>
    collection.findOneAndUpdate(
      { _id: `${key}:${windowIndex}` },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date((windowIndex + 1) * windowMs) },
      },
      { upsert: true, returnDocument: 'after' }
    );

  let doc;
  try {
    doc = await increment();
  } catch (error) {
    // Two first requests in a window can race on the upsert
    if (!(error instanceof MongoServerError) || error.code !== 11000) {
      throw error;
    }
    doc = await increment();
  }
  return (doc?.count ?? 1) <= limit;
}

export function tooManyRequests(res: NextApiResponse) {
  return res
    .status(429)
    .json({ error: 'Too many requests. Please try again later.' });
}
