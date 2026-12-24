import type { Db } from 'mongodb';
import { InviteCollection } from '../models/Invite';
import { UserCollection } from '../models/User';

/**
 * Deletes the phone numbers left from when sign-in used them. Some old invites
 * were accepted by number, so those guests are linked by account first.
 * Safe to re-run, or to resume after a failure.
 */
export async function removePhoneNumbers(db: Db) {
  const users = db.collection(UserCollection);
  const invites = db.collection(InviteCollection);
  const hasPhone = { phoneNumber: { $exists: true } };

  for await (const user of users.find(hasPhone)) {
    if (user.phoneNumber) {
      await invites.updateMany(
        { phoneNumber: user.phoneNumber, status: 'accepted' },
        { $addToSet: { acceptedUserIds: user._id } as object }
      );
    }
  }

  const unset = { $unset: { phoneNumber: '' as const } };
  const { modifiedCount: inviteCount } = await invites.updateMany(
    hasPhone,
    unset
  );
  const { modifiedCount: userCount } = await users.updateMany(hasPhone, unset);
  return { userCount, inviteCount };
}
