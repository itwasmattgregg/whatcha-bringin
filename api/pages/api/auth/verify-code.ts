import type { NextApiRequest, NextApiResponse } from 'next';
import { getDb } from '../../../lib/db';
import { verifyCode } from '../../../lib/twilio';
import { normalizePhoneNumber, phoneNumberSchema } from '../../../lib/phone';
import { tooManyRequests, withinRateLimit } from '../../../lib/rateLimit';
import { generateToken } from '../../../lib/auth';
import { UserCollection } from '../../../models/User';
import { z } from 'zod';

const verifyCodeSchema = z.object({
  phoneNumber: phoneNumberSchema,
  code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { phoneNumber, code } = verifyCodeSchema.parse(req.body);

    if (!(await withinRateLimit(`verify-code:${phoneNumber}`, 10, 15 * 60))) {
      return tooManyRequests(res);
    }

    // App store review account: only active when both variables are set
    const testPhoneNumber = process.env.TEST_PHONE_NUMBER;
    const testCode = process.env.TEST_VERIFICATION_CODE;
    const isTestLogin =
      Boolean(testPhoneNumber && testCode) &&
      phoneNumber === normalizePhoneNumber(testPhoneNumber!) &&
      code === testCode;

    // Development only: any +1550 number works with code 123456
    const isDevLogin =
      process.env.NODE_ENV === 'development' &&
      phoneNumber.startsWith('+1550') &&
      code === '123456';

    let isVerified = isTestLogin || isDevLogin;

    if (!isVerified) {
      try {
        isVerified = await verifyCode(phoneNumber, code);
      } catch (verifyError) {
        const twilioError = verifyError as {
          code?: number;
          message?: string;
          status?: number;
        };

        // Handle specific Twilio error codes
        if (twilioError.code === 60200) {
          return res.status(400).json({ error: 'Invalid phone number format' });
        } else if (twilioError.code === 60202) {
          return res
            .status(429)
            .json({
              error:
                'Too many verification attempts. Please request a new code.',
            });
        } else if (twilioError.code === 20429) {
          return res
            .status(429)
            .json({ error: 'Too many requests. Please try again later.' });
        }

        // For other errors, treat as invalid code
        return res
          .status(401)
          .json({ error: 'Invalid or expired verification code' });
      }
    }

    if (!isVerified) {
      return res
        .status(401)
        .json({ error: 'Invalid or expired verification code' });
    }

    const db = await getDb();
    const user = await db.collection(UserCollection).findOneAndUpdate(
      { phoneNumber },
      { $setOnInsert: { createdAt: new Date() } },
      { upsert: true, returnDocument: 'after' }
    );

    // Generate token
    const token = generateToken(user!._id.toString());

    return res.status(200).json({
      token,
      user: {
        _id: user!._id.toString(),
        phoneNumber: user!.phoneNumber,
        name: user!.name,
        createdAt: user!.createdAt,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Invalid request', details: error.issues });
    }
    console.error('Error verifying code:', error);
    return res.status(500).json({ error: 'Failed to verify code' });
  }
}
