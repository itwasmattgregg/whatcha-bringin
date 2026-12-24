import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { getDb } from '../../lib/db';
import backupHandler from '../../pages/api/auth/backup';
import deviceHandler from '../../pages/api/auth/device';
import restoreHandler from '../../pages/api/auth/restore';
import sessionHandler from '../../pages/api/auth/session';

interface Body {
  token: string;
  recoveryKey: string;
  user: { _id: string };
}

const createdIds: string[] = [];

async function call(
  handler: unknown,
  method: string,
  options: { token?: string; body?: unknown; ip?: string } = {}
) {
  const result = { status: 200, body: {} as Body };
  const res = {
    setHeader() {},
    status(code: number) {
      result.status = code;
      return res;
    },
    json(body: unknown) {
      result.body = JSON.parse(JSON.stringify(body));
      return res;
    },
  };
  await (handler as NextApiHandler)(
    {
      method,
      headers: {
        'x-forwarded-for': options.ip ?? randomUUID(),
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      query: {},
      body: options.body,
    } as unknown as NextApiRequest,
    res as unknown as NextApiResponse
  );
  return result;
}

async function newAccount() {
  const { status, body } = await call(deviceHandler, 'POST');
  assert.equal(status, 201);
  createdIds.push(body.user._id);
  return body;
}

const backup = async (token: string, replaceExisting = false) =>
  (await call(backupHandler, 'POST', { token, body: { replaceExisting } })).body
    .recoveryKey;
const restore = (recoveryKey: unknown, ip?: string) =>
  call(restoreHandler, 'POST', { body: { recoveryKey }, ip });
const sessionStatus = async (token: string) =>
  (await call(sessionHandler, 'GET', { token })).status;

test.after(async () => {
  const db = await getDb();
  await db
    .collection('users')
    .deleteMany({ _id: { $in: createdIds.map((id) => new ObjectId(id)) } });
});

test('each device gets its own account and a session', async () => {
  const [a, b] = [await newAccount(), await newAccount()];
  assert.notEqual(a.user._id, b.user._id);
  const session = await call(sessionHandler, 'GET', { token: a.token });
  assert.equal(session.status, 200);
  assert.equal(session.body.user._id, a.user._id);
  assert.deepEqual(Object.keys(session.body.user).sort(), ['_id', 'createdAt']);
});

test('keys are 256 bits, unique, and stored only as hashes', async () => {
  const account = await newAccount();
  const keys = [await backup(account.token), await backup(account.token)];
  assert.notEqual(keys[0], keys[1]);
  for (const key of [...keys, account.token]) {
    assert.equal(Buffer.from(key.slice(4), 'base64url').length, 32);
  }
  const user = await (await getDb())
    .collection('users')
    .findOne({ _id: new ObjectId(account.user._id) });
  const stored = JSON.stringify(user);
  for (const key of [...keys, account.token]) {
    assert.ok(!stored.includes(key.slice(4)));
  }
});

test('a backup restores the same account on another phone', async () => {
  const account = await newAccount();
  const restored = await restore(await backup(account.token));
  assert.equal(restored.status, 200);
  assert.equal(restored.body.user._id, account.user._id);
  assert.notEqual(restored.body.token, account.token);
  assert.equal(await sessionStatus(restored.body.token), 200);
  assert.equal(await sessionStatus(account.token), 200);
});

test('replacing backups kills old ones and signs out other phones', async () => {
  const account = await newAccount();
  const oldKey = await backup(account.token);
  const other = await restore(oldKey);
  const newKey = await backup(account.token, true);

  assert.equal((await restore(oldKey)).status, 404);
  assert.equal(await sessionStatus(other.body.token), 401);
  assert.equal(await sessionStatus(account.token), 200);
  assert.equal((await restore(newKey)).status, 200);
});

test('a session token is not a recovery key, or the reverse', async () => {
  const account = await newAccount();
  const key = await backup(account.token);
  assert.equal((await restore(account.token)).status, 404);
  assert.equal(await sessionStatus(key), 401);
  assert.equal((await restore({ $ne: null })).status, 400);
});

test('restore attempts are limited per client', async () => {
  const ip = randomUUID();
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) {
    statuses.push((await restore(`wbr_${randomUUID()}`, ip)).status);
  }
  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(404));
  // The fixed window can roll over mid-test, which allows a few more
  assert.ok([429, 404].includes(statuses[10]));
  const db = await getDb();
  const counters = await db
    .collection<{ _id: string; count: number }>('rateLimits')
    .find({ _id: { $regex: `^restore:ip:${ip}:` } })
    .toArray();
  assert.equal(counters.reduce((sum, c) => sum + c.count, 0), 11);
  if (counters.length === 1) assert.equal(statuses[10], 429);
});

test('phone sign-ins keep their account when the app upgrades', async () => {
  const db = await getDb();
  const { insertedId } = await db
    .collection('users')
    .insertOne({ phoneNumber: `test-${randomUUID()}`, createdAt: new Date() });
  createdIds.push(insertedId.toString());
  const legacy = jwt.sign({ userId: insertedId.toString() }, process.env.JWT_SECRET!, {
    expiresIn: '30d',
  });

  const upgraded = await call(sessionHandler, 'POST', { token: legacy });
  assert.equal(upgraded.status, 200);
  assert.equal(upgraded.body.user._id, insertedId.toString());
  assert.equal(await sessionStatus(upgraded.body.token), 200);

  // Still valid until it expires, in case the app missed the response...
  assert.equal(await sessionStatus(legacy), 200);
  // ...but replacing backups signs it out like any other device
  await backup(upgraded.body.token, true);
  assert.equal(await sessionStatus(legacy), 401);
});
