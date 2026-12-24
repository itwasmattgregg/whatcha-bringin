import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import { restoreAccount } from '../../../lib/auth';
import { getDb } from '../../../lib/db';
import {
  getClientIp,
  tooManyRequests,
  withinRateLimit,
} from '../../../lib/rateLimit';

const restoreSchema = z.object({ recoveryKey: z.string().max(100) });

/** Signs a device in to the account that a backup file belongs to. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    if (
      !(await withinRateLimit(`restore:ip:${getClientIp(req)}`, 10, 15 * 60))
    ) {
      return tooManyRequests(res);
    }

    const body = restoreSchema.safeParse(req.body);
    if (!body.success) {
      return res.status(400).json({ error: 'Invalid request' });
    }

    const session = await restoreAccount(await getDb(), body.data.recoveryKey);
    if (!session) {
      return res.status(404).json({
        error: 'This backup no longer works. It may have been replaced.',
      });
    }
    return res.status(200).json(session);
  } catch (error) {
    console.error('Error restoring account:', error);
    return res.status(500).json({ error: 'Failed to restore account' });
  }
}
