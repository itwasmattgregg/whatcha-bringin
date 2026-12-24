import type { NextApiRequest, NextApiResponse } from 'next';
import { verifyToken } from './auth';
import { getDb } from './db';
import { parseObjectId } from './objectId';
import { UserCollection } from '../models/User';

export interface AuthenticatedRequest extends NextApiRequest {
  userId?: string;
}

/** User id from a valid bearer token, or null. */
export function getTokenUserId(req: NextApiRequest): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  try {
    return verifyToken(authHeader.substring(7)).userId;
  } catch {
    return null;
  }
}

export function withAuth(
  handler: (req: AuthenticatedRequest, res: NextApiResponse) => Promise<void>
) {
  return async (req: AuthenticatedRequest, res: NextApiResponse) => {
    const userId = getTokenUserId(req);
    const userObjectId = parseObjectId(userId);
    if (!userId || !userObjectId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Tokens outlive deleted accounts, so check the user still exists
    try {
      const db = await getDb();
      const user = await db
        .collection(UserCollection)
        .findOne({ _id: userObjectId }, { projection: { _id: 1 } });
      if (!user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
    } catch (error) {
      console.error('Error authenticating request:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }

    req.userId = userId;
    return handler(req, res);
  };
}
