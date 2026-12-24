/** Creates the MongoDB indexes the API's queries rely on. Safe to re-run. */
import { getClient, getDb } from '../lib/db';
import { UserCollection } from '../models/User';
import { GatheringCollection } from '../models/Gathering';
import { ItemCollection } from '../models/Item';
import { InviteCollection } from '../models/Invite';

async function main() {
  const db = await getDb();

  await db.collection(GatheringCollection).createIndex({ hostId: 1, date: 1 });
  await db.collection(ItemCollection).createIndex({ gatheringId: 1 });
  await db.collection(ItemCollection).createIndex({ claimedBy: 1 });
  await db.collection(InviteCollection).createIndex({ gatheringId: 1 });
  await db.collection(InviteCollection).createIndex({ acceptedUserIds: 1 });
  await db.collection(InviteCollection).createIndex({ hashedCode: 1 });
  await db.collection(InviteCollection).createIndex({ code: 1 });

  // Last, because it fails if duplicate accounts already exist
  await db
    .collection(UserCollection)
    .createIndex({ phoneNumber: 1 }, { unique: true });

  console.log('Indexes created');
}

main()
  .catch((error) => {
    console.error('Failed to create indexes:', error);
    process.exitCode = 1;
  })
  .finally(async () => (await getClient()).close());
