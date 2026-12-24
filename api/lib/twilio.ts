import twilio from 'twilio';
import { normalizePhoneNumber } from './phone';

if (
  !process.env.TWILIO_ACCOUNT_SID ||
  !process.env.TWILIO_AUTH_TOKEN ||
  !process.env.TWILIO_VERIFY_SERVICE_SID
) {
  throw new Error(
    'Twilio credentials are missing. Please add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID to .env.local'
  );
}

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);
const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;

/**
 * Send verification code using Twilio Verify API
 * @param phoneNumber - Phone number in E.164 format (e.g., +15551234567)
 * @returns Verification SID
 */
export async function sendVerificationCode(
  phoneNumber: string
): Promise<string> {
  if (!verifyServiceSid) {
    throw new Error('TWILIO_VERIFY_SERVICE_SID is not set');
  }

  // Normalize phone number to E.164 format
  const normalizedPhone = normalizePhoneNumber(phoneNumber);

  try {
    const verification = await client.verify.v2
      .services(verifyServiceSid)
      .verifications.create({
        to: normalizedPhone,
        channel: 'sms',
      });

    console.log(
      `Verification sent successfully. SID: ${verification.sid}, Status: ${verification.status}`
    );
    return verification.sid;
  } catch (error) {
    const twilioError = error as {
      code?: number;
      message?: string;
      status?: number;
      moreInfo?: string;
    };
    console.error('Twilio Verify error details:', {
      code: twilioError.code,
      message: twilioError.message,
      status: twilioError.status,
      moreInfo: twilioError.moreInfo,
    });
    throw error;
  }
}

/**
 * Verify code using Twilio Verify API
 * @param phoneNumber - Phone number in E.164 format
 * @param code - 6-digit verification code
 * @returns true if verification is successful
 */
export async function verifyCode(
  phoneNumber: string,
  code: string
): Promise<boolean> {
  if (!verifyServiceSid) {
    throw new Error('TWILIO_VERIFY_SERVICE_SID is not set');
  }

  // Normalize phone number to E.164 format (must match the number used in sendVerificationCode)
  const normalizedPhone = normalizePhoneNumber(phoneNumber);

  try {
    const verificationCheck = await client.verify.v2
      .services(verifyServiceSid)
      .verificationChecks.create({
        to: normalizedPhone,
        code: code,
      });

    console.log(
      `Verification check result. SID: ${verificationCheck.sid}, Status: ${verificationCheck.status}`
    );

    return verificationCheck.status === 'approved';
  } catch (error) {
    const twilioError = error as {
      code?: number;
      message?: string;
      status?: number;
    };
    console.error('Twilio Verify check error:', {
      code: twilioError.code,
      message: twilioError.message,
      status: twilioError.status,
    });
    throw error;
  }
}

export default client;
