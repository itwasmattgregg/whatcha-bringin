import type { NextApiResponse } from 'next';
import { getDb } from '../../../../lib/db';
import { withAuth, AuthenticatedRequest } from '../../../../lib/middleware';
import {
  generateInviteCode,
  generateInviteToken,
  hashInviteCode,
} from '../../../../lib/inviteCodes';
import { GatheringCollection } from '../../../../models/Gathering';
import { InviteCollection } from '../../../../models/Invite';
import type { Db } from 'mongodb';
import { parseObjectId } from '../../../../lib/objectId';

async function generateUniqueCode(db: Db): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateInviteCode();
    const taken = await db
      .collection(InviteCollection)
      .findOne({ code }, { projection: { _id: 1 } });
    if (!taken) {
      return code;
    }
  }
  throw new Error('Could not generate a unique invite code');
}

async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const gatheringId = parseObjectId(req.query.id);

  if (!gatheringId) {
    return res.status(400).json({ error: 'Invalid gathering ID' });
  }

  try {
    const db = await getDb();
    const gatheringFilter = { _id: gatheringId, deletedAt: { $exists: false } };

    // Verify gathering exists and user is host
    const gathering = await db
      .collection(GatheringCollection)
      .findOne(gatheringFilter);

    if (!gathering) {
      return res.status(404).json({ error: 'Gathering not found' });
    }

    if (gathering.hostId.toString() !== req.userId) {
      return res
        .status(403)
        .json({ error: 'Only the host can generate invites' });
    }

    // Check if invite already exists for this gathering
    let invite = await db.collection(InviteCollection).findOne({ gatheringId });

    if (!invite) {
      // Upsert so that concurrent requests share one invite
      invite = await db.collection(InviteCollection).findOneAndUpdate(
        { gatheringId },
        {
          $setOnInsert: {
            status: 'pending',
            code: await generateUniqueCode(db),
            hashedCode: generateInviteToken(),
            createdAt: new Date(),
            acceptedUserIds: [],
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // Ensure we always have a hashed code stored
    if (invite && invite.code && !invite.hashedCode) {
      invite.hashedCode = hashInviteCode(invite.code);
      await db
        .collection(InviteCollection)
        .updateOne(
          { _id: invite._id },
          { $set: { hashedCode: invite.hashedCode } }
        );
    }

    // Generate shareable message and link
    const inviteLink = `${
      process.env.APP_URL || 'https://whatcha-bringin.app'
    }/invite/${invite!.hashedCode}`;
    const shareMessage = `You're invited to "${gathering.name}"! 🎉

📅 ${new Date(gathering.date).toLocaleDateString('en-US', { timeZone: 'UTC' })} at ${gathering.time}
📍 ${gathering.address}

Join us in Watcha Bringin! Use in-app code: ${invite!.code}
Or visit: ${inviteLink}`;

    return res.status(200).json({
      success: true,
      code: invite!.code,
      link: inviteLink,
      message: shareMessage,
      hashedCode: invite!.hashedCode,
    });
  } catch (error) {
    console.error('Error generating invite:', error);
    return res.status(500).json({ error: 'Failed to generate invite' });
  }
}

export default withAuth(handler);
