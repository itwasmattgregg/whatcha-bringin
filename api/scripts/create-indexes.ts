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

  const users = db.collection(UserCollection);
  await users.createIndex({ sessionHashes: 1 });
  await users.createIndex({ recoveryKeyHashes: 1 });

  // Accounts no longer have phone numbers, and a unique index would treat every
  // account without one as a duplicate
  const existing = await users.indexes();
  if (existing.some((index) => index.name === 'phoneNumber_1')) {
    await users.dropIndex('phoneNumber_1');
  }

  console.log('Indexes created');
}

main()
  .catch((error) => {
    console.error('Failed to create indexes:', error);
    process.exitCode = 1;
  })
  .finally(async () => (await getClient()).close());
