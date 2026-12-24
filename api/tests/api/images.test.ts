import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import type { NextApiResponse } from 'next';
import cloudinary, { publicIdFromUrl } from '../../lib/cloudinary';
import { getDb } from '../../lib/db';
import type { AuthenticatedRequest } from '../../lib/middleware';
import { findUnusedImages } from '../../lib/unusedImages';
import gatheringHandler from '../../pages/api/gatherings/[id]';
import deleteAccountHandler from '../../pages/api/auth/delete-account';

const urlFor = (name: string) =>
  `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/v1700000000/whatcha-bringin/${name}.jpg`;

let host: ObjectId;
let id: ObjectId;
let old: string;

async function call(
  handler: typeof gatheringHandler,
  method: string,
  body?: unknown
) {
  let status = 200;
  const token = jwt.sign({ userId: host.toString() }, process.env.JWT_SECRET!);
  const res = {
    status(code: number) {
      status = code;
      return res;
    },
    json() {
      return res;
    },
  };
  await handler(
    {
      method,
      headers: { authorization: `Bearer ${token}` },
      query: { id: id.toString() },
      body,
    } as unknown as AuthenticatedRequest,
    res as unknown as NextApiResponse
  );
  return status;
}

function mockDestroy(t: TestContext, fail = false) {
  const destroyed: string[] = [];
  t.mock.method(cloudinary.uploader, 'destroy', async (publicId: string) => {
    destroyed.push(publicId);
    if (fail) throw new Error('Cloudinary is down');
    return { result: 'ok' };
  });
  return destroyed;
}

const findGathering = async () =>
  (await getDb()).collection('gatherings').findOne({ _id: id });

test.beforeEach(async () => {
  const db = await getDb();
  host = new ObjectId();
  id = new ObjectId();
  old = `old-${id}`;
  await db
    .collection('users')
    .insertOne({ _id: host, phoneNumber: `test-${host}`, createdAt: new Date() });
  await db.collection('gatherings').insertOne({
    _id: id,
    hostId: host,
    name: 'Image test',
    date: '2030-01-01',
    time: '12:00',
    address: '1 Test St',
    coverImage: urlFor(old),
    createdAt: new Date(),
  });
});

test.afterEach(async () => {
  const db = await getDb();
  await db.collection('users').deleteOne({ _id: host });
  await db.collection('gatherings').deleteMany({ hostId: host });
});

test('only our own upload URLs map to a public id', () => {
  assert.equal(publicIdFromUrl(urlFor('abc')), 'whatcha-bringin/abc');
  assert.equal(publicIdFromUrl(urlFor('abc').replace('whatcha-bringin/', 'x/')), null);
  assert.equal(
    publicIdFromUrl('https://res.cloudinary.com/other/image/upload/v1/whatcha-bringin/a.jpg'),
    null
  );
  assert.equal(publicIdFromUrl('https://example.com/a.jpg'), null);
});

test('replacing a cover image deletes only the old one', async (t) => {
  const destroyed = mockDestroy(t);
  t.mock.method(cloudinary.uploader, 'upload', async () => ({
    secure_url: urlFor('new'),
  }));
  const status = await call(gatheringHandler, 'PUT', {
    coverImage: 'data:image/png;base64,AAAA',
  });
  assert.equal(status, 200);
  assert.deepEqual(destroyed, [`whatcha-bringin/${old}`]);
  assert.equal((await findGathering())?.coverImage, urlFor('new'));
});

test('removing a cover image deletes it', async (t) => {
  const destroyed = mockDestroy(t);
  assert.equal(await call(gatheringHandler, 'PUT', { removeCoverImage: true }), 200);
  assert.deepEqual(destroyed, [`whatcha-bringin/${old}`]);
});

test('other edits keep the image', async (t) => {
  const destroyed = mockDestroy(t);
  assert.equal(await call(gatheringHandler, 'PUT', { name: 'Renamed' }), 200);
  assert.deepEqual(destroyed, []);
  assert.equal((await findGathering())?.coverImage, urlFor(old));
});

test('deleting a gathering deletes its image, even if Cloudinary fails', async (t) => {
  const destroyed = mockDestroy(t, true);
  assert.equal(await call(gatheringHandler, 'DELETE'), 200);
  assert.deepEqual(destroyed, [`whatcha-bringin/${old}`]);
  const gathering = await findGathering();
  assert.ok(gathering?.deletedAt);
  assert.equal(gathering?.coverImage, null);
});

test('deleting an account deletes images, including from deleted gatherings', async (t) => {
  const destroyed = mockDestroy(t);
  const db = await getDb();
  await db.collection('gatherings').insertOne({
    hostId: host,
    coverImage: urlFor(`gone-${id}`),
    deletedAt: new Date(),
  });
  assert.equal(await call(deleteAccountHandler, 'DELETE'), 200);
  assert.deepEqual(destroyed.sort(), [
    `whatcha-bringin/gone-${id}`,
    `whatcha-bringin/${old}`,
  ]);
});

test('cleanup finds unused images across pages, skipping used and recent ones', async (t) => {
  const image = (name: string, created_at = '2025-01-01T00:00:00Z') => ({
    public_id: `whatcha-bringin/${name}`,
    created_at,
  });
  t.mock.method(
    cloudinary.api,
    'resources',
    async (options: { next_cursor?: string }) =>
      options.next_cursor
        ? { resources: [image('orphan-2')] }
        : {
            resources: [
              image(old),
              image('orphan-1'),
              image('fresh', new Date().toISOString()),
            ],
            next_cursor: 'page2',
          }
  );
  const { unused } = await findUnusedImages(await getDb());
  assert.deepEqual(unused, [
    'whatcha-bringin/orphan-1',
    'whatcha-bringin/orphan-2',
  ]);
});
