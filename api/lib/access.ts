import type { Db, Document, ObjectId, WithId } from 'mongodb';
import { InviteCollection } from '../models/Invite';

/** True if the user hosts the gathering or has joined it through an invite. */
export async function canAccessGathering(
  db: Db,
  gathering: WithId<Document>,
  userId: ObjectId
): Promise<boolean> {
  if (userId.equals(gathering.hostId)) {
    return true;
  }

  const joined = await db
    .collection(InviteCollection)
    .findOne(
      { gatheringId: gathering._id, acceptedUserIds: userId },
      { projection: { _id: 1 } }
    );
  return Boolean(joined);
}
