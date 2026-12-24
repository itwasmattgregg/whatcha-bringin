import type { Db, Document, ObjectId, WithId } from 'mongodb';
import { InviteCollection } from '../models/Invite';
import { UserCollection } from '../models/User';

/** True if the user hosts the gathering or has joined it through an invite. */
export async function canAccessGathering(
  db: Db,
  gathering: WithId<Document>,
  userId: ObjectId
): Promise<boolean> {
  if (userId.equals(gathering.hostId)) {
    return true;
  }

  const invites = db.collection(InviteCollection);
  const joined = await invites.findOne(
    { gatheringId: gathering._id, acceptedUserIds: userId },
    { projection: { _id: 1 } }
  );
  if (joined) {
    return true;
  }

  // Older invites were addressed to a phone number instead of a user
  const user = await db
    .collection(UserCollection)
    .findOne({ _id: userId }, { projection: { phoneNumber: 1 } });
  if (!user?.phoneNumber) {
    return false;
  }
  const phoneInvite = await invites.findOne(
    {
      gatheringId: gathering._id,
      phoneNumber: user.phoneNumber,
      status: 'accepted',
    },
    { projection: { _id: 1 } }
  );
  return Boolean(phoneInvite);
}
