import type { NextApiRequest, NextApiResponse } from 'next';
import { findSession, type Session } from './auth';
import { getDb } from './db';

export interface AuthenticatedRequest extends NextApiRequest {
  userId?: string;
  session?: Session;
}

/** Session for the request's bearer token, or null. */
export async function getSession(req: NextApiRequest): Promise<Session | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  return findSession(await getDb(), authHeader.substring(7));
}

export function withAuth(
  handler: (req: AuthenticatedRequest, res: NextApiResponse) => Promise<void>
) {
  return async (req: AuthenticatedRequest, res: NextApiResponse) => {
    let session: Session | null;
    try {
      session = await getSession(req);
    } catch (error) {
      console.error('Error authenticating request:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
    if (!session) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    req.session = session;
    req.userId = session.user._id.toString();
    return handler(req, res);
  };
}
