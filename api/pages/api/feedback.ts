import type { NextApiRequest, NextApiResponse } from 'next';
import { getDb } from '../../lib/db';
import { FeedbackCollection } from '../../models/Feedback';
import { verifyRecaptcha } from '../../lib/recaptcha';
import { sendFeedbackEmail } from '../../lib/email';
import { z } from 'zod';
import { createGithubIssue } from '../../lib/github';
import { getSession } from '../../lib/middleware';
import {
  getClientIp,
  tooManyRequests,
  withinRateLimit,
} from '../../lib/rateLimit';

const feedbackSchema = z.object({
  email: z.email('Invalid email address'),
  message: z
    .string()
    .min(10, 'Message must be at least 10 characters')
    .max(2000, 'Message is too long'),
  type: z.enum(['praise', 'bug', 'feature-request', 'other']).optional(),
  // Not needed from signed-in app users
  recaptchaToken: z.string().optional(),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Enable CORS for public feedback endpoint
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight request
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { email, message, type, recaptchaToken } = feedbackSchema.parse(
      req.body
    );

    const ipAddress = getClientIp(req);
    if (!(await withinRateLimit(`feedback:ip:${ipAddress}`, 10, 60 * 60))) {
      return tooManyRequests(res);
    }

    // The app has no reCAPTCHA; its feedback is only limited by the cap above
    const isHuman =
      (await getSession(req)) !== null ||
      (Boolean(recaptchaToken) && (await verifyRecaptcha(recaptchaToken!)));
    if (!isHuman) {
      console.error('reCAPTCHA verification failed for feedback submission');
      return res
        .status(400)
        .json({ error: 'reCAPTCHA verification failed. Please try again.' });
    }

    const db = await getDb();

    const userAgent = req.headers['user-agent'] || 'unknown';

    // Save feedback to database
    const result = await db.collection(FeedbackCollection).insertOne({
      email,
      message,
      type: type || 'other',
      createdAt: new Date(),
      ipAddress,
      userAgent,
    });

    // Wait for notifications: serverless functions can be frozen as soon as the
    // response is sent. Failures are logged but don't fail the submission.
    const notifications: Promise<unknown>[] = [
      sendFeedbackEmail({ email, message, type }),
    ];

    if (type === 'bug' || type === 'feature-request') {
      const isBug = type === 'bug';
      // The issue tracker may be public, so refer to the stored feedback
      // instead of including the reporter's email address.
      const issueBody = `${message}\n\n---\nFeedback ID: ${result.insertedId}\nType: ${type}`;
      notifications.push(
        createGithubIssue(message, issueBody, {
          labels: ['support-form', isBug ? 'bug' : 'feature-request'],
          titlePrefix: isBug ? 'Bug' : 'Feature request',
        })
      );
    }

    for (const outcome of await Promise.allSettled(notifications)) {
      if (outcome.status === 'rejected') {
        console.error('Failed to send feedback notification:', outcome.reason);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Thank you for your feedback!',
      id: result.insertedId.toString(),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Invalid request', details: error.issues });
    }
    console.error('Error submitting feedback:', error);
    return res
      .status(500)
      .json({ error: 'Failed to submit feedback. Please try again later.' });
  }
}
