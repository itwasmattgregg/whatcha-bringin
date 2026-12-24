import type { NextApiRequest, NextApiResponse } from 'next';
import { sendVerificationCode } from '../../../lib/twilio';
import { normalizePhoneNumber, phoneNumberSchema } from '../../../lib/phone';
import {
  getClientIp,
  tooManyRequests,
  withinRateLimit,
} from '../../../lib/rateLimit';
import { z } from 'zod';

const sendCodeSchema = z.object({
  phoneNumber: phoneNumberSchema,
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { phoneNumber } = sendCodeSchema.parse(req.body);

    // Every code costs money, so cap them per number and per client
    const allowed =
      (await withinRateLimit(`send-code:phone:${phoneNumber}`, 5, 60 * 60)) &&
      (await withinRateLimit(`send-code:ip:${getClientIp(req)}`, 30, 60 * 60));
    if (!allowed) {
      return tooManyRequests(res);
    }

    // No SMS for the app store review account, or for +1550 numbers in
    // development (iOS rejects 555 numbers as invalid). See verify-code.
    const testPhoneNumber = process.env.TEST_PHONE_NUMBER;
    const isTestAccount =
      Boolean(testPhoneNumber) &&
      phoneNumber === normalizePhoneNumber(testPhoneNumber!);
    const isDevTestNumber =
      process.env.NODE_ENV === 'development' && phoneNumber.startsWith('+1550');

    if (isTestAccount || isDevTestNumber) {
      return res
        .status(200)
        .json({ success: true, message: 'Verification code sent' });
    }

    try {
      await sendVerificationCode(phoneNumber);
      return res
        .status(200)
        .json({ success: true, message: 'Verification code sent' });
    } catch (verifyError) {
      const twilioError =
        typeof verifyError === 'object' && verifyError !== null
          ? (verifyError as { code?: number; message?: string })
          : undefined;

      console.error('Failed to send verification code:', verifyError);

      // Return appropriate error based on Twilio error code
      if (twilioError?.code === 60200) {
        return res.status(400).json({ error: 'Invalid phone number format' });
      } else if (twilioError?.code === 60203) {
        return res
          .status(429)
          .json({ error: 'Too many attempts. Please try again later.' });
      } else {
        return res.status(500).json({
          error: 'Failed to send verification code',
          details:
            process.env.NODE_ENV === 'development'
              ? twilioError?.message
              : undefined,
        });
      }
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Invalid request', details: error.issues });
    }
    console.error('Error sending verification code:', error);
    return res.status(500).json({ error: 'Failed to send verification code' });
  }
}
