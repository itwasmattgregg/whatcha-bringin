import type { NextApiResponse } from 'next';
import { z } from 'zod';
import { createRecoveryKey } from '../../../lib/auth';
import { getDb } from '../../../lib/db';
import { AuthenticatedRequest, withAuth } from '../../../lib/middleware';

const backupSchema = z.object({ replaceExisting: z.boolean() });

/** Creates a recovery key for the app to save in a backup file. */
async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = backupSchema.safeParse(req.body);
  const { user, sessionHash } = req.session!;
  if (!body.success || !sessionHash) {
    return res.status(400).json({ error: 'Invalid request' });
  }

  try {
    const recoveryKey = await createRecoveryKey(
      await getDb(),
      user._id,
      sessionHash,
      body.data.replaceExisting
    );
    if (!recoveryKey) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ recoveryKey });
  } catch (error) {
    console.error('Error creating backup:', error);
    return res.status(500).json({ error: 'Failed to create backup' });
  }
}

export default withAuth(handler);
