import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { canAccessGathering } from '../../lib/access';
import { getClient } from '../../lib/db';
import { removePhoneNumbers } from '../../lib/removePhoneNumbers';

test('phone numbers are removed without locking out guests', async (t) => {
  // Its own database, since this changes every user
  const db = (await getClient()).db(`phone_test_${new ObjectId()}`);
  t.after(() => db.dropDatabase());

  const [guest, declined, modern] = [1, 2, 3].map(() => new ObjectId());
  const hostId = new ObjectId();
  const gathering = { _id: new ObjectId(), hostId };
  await db.collection('users').insertMany([
    { _id: guest, phoneNumber: '+15501111111', sessionHashes: ['keep'] },
    { _id: declined, phoneNumber: '+15502222222' },
    { _id: modern },
  ]);
  await db.collection('invites').insertMany([
    {
      gatheringId: gathering._id,
      phoneNumber: '+15501111111',
      status: 'accepted',
    },
    {
      gatheringId: gathering._id,
      phoneNumber: '+15502222222',
      status: 'declined',
    },
  ]);

  assert.deepEqual(await removePhoneNumbers(db), {
    userCount: 2,
    inviteCount: 2,
  });

  assert.equal(await canAccessGathering(db, gathering, guest), true);
  assert.equal(await canAccessGathering(db, gathering, declined), false);
  assert.equal(await canAccessGathering(db, gathering, modern), false);
  for (const name of ['users', 'invites']) {
    const withPhone = { phoneNumber: { $exists: true } };
    assert.equal(await db.collection(name).countDocuments(withPhone), 0);
  }
  const user = await db.collection('users').findOne({ _id: guest });
  assert.deepEqual(user, { _id: guest, sessionHashes: ['keep'] });

  assert.deepEqual(await removePhoneNumbers(db), {
    userCount: 0,
    inviteCount: 0,
  });
});
