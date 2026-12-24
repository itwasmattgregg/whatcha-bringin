import type { NextApiResponse } from 'next';
import { createSession, toClientUser } from '../../../lib/auth';
import { getDb } from '../../../lib/db';
import { AuthenticatedRequest, withAuth } from '../../../lib/middleware';

async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  const { user, sessionHash } = req.session!;

  if (req.method === 'GET') {
    return res.status(200).json({ user: toClientUser(user) });
  }

  // Swap a phone sign-in token for one that doesn't expire
  if (req.method === 'POST') {
    if (sessionHash) {
      return res.status(400).json({ error: 'Session is already up to date' });
    }
    try {
      const session = await createSession(await getDb(), user._id);
      return session
        ? res.status(200).json(session)
        : res.status(401).json({ error: 'Unauthorized' });
    } catch (error) {
      console.error('Error creating session:', error);
      return res.status(500).json({ error: 'Failed to update session' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}

export default withAuth(handler);
