import type { NextApiRequest, NextApiResponse } from 'next';
import { createAccount } from '../../../lib/auth';
import { getDb } from '../../../lib/db';
import {
  getClientIp,
  tooManyRequests,
  withinRateLimit,
} from '../../../lib/rateLimit';

/** Creates an account that belongs to the calling device. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // High enough for a party's worth of guests on one Wi-Fi network
    if (
      !(await withinRateLimit(`new-account:ip:${getClientIp(req)}`, 60, 3600))
    ) {
      return tooManyRequests(res);
    }
    return res.status(201).json(await createAccount(await getDb()));
  } catch (error) {
    console.error('Error creating account:', error);
    return res.status(500).json({ error: 'Failed to create account' });
  }
}
