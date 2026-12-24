import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ObjectId } from 'mongodb';
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { getDb } from '../../lib/db';
import { generateToken } from '../../lib/auth';
import { escapeHtml } from '../../lib/email';
import { phoneNumberSchema } from '../../lib/phone';
import { withinRateLimit } from '../../lib/rateLimit';
import { verifyRecaptcha } from '../../lib/recaptcha';
import gatheringsHandler from '../../pages/api/gatherings/index';
import gatheringHandler from '../../pages/api/gatherings/[id]';
import itemsHandler from '../../pages/api/gatherings/[id]/items';
import claimHandler from '../../pages/api/gatherings/[id]/claim-item';
import inviteHandler from '../../pages/api/gatherings/[id]/invite';
import inviteLookupHandler from '../../pages/api/invites/[code]';
import joinHandler from '../../pages/api/invites/[code]/join';
import sendCodeHandler from '../../pages/api/auth/send-code';
import verifyCodeHandler from '../../pages/api/auth/verify-code';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

interface CallOptions {
  method?: string;
  as?: ObjectId;
  query?: Record<string, string>;
  body?: unknown;
  ip?: string;
}

async function call(handler: unknown, options: CallOptions = {}) {
  const result: { status: number; body: Json } = { status: 200, body: null };
  const res = {
    setHeader() {},
    status(code: number) {
      result.status = code;
      return res;
    },
    json(body: Json) {
      // Round-trip so ids look the way clients see them
      result.body = JSON.parse(JSON.stringify(body));
      return res;
    },
    end() {
      return res;
    },
  };
  const headers: Record<string, string> = {
    'x-forwarded-for': options.ip ?? randomUUID(),
  };
  if (options.as) {
    headers.authorization = `Bearer ${generateToken(options.as.toString())}`;
  }
  await (handler as NextApiHandler)(
    {
      method: options.method ?? 'GET',
      headers,
      query: options.query ?? {},
      body: options.body,
    } as unknown as NextApiRequest,
    res as unknown as NextApiResponse
  );
  return result;
}

const randomPhone = () =>
  `+1550${Math.floor(1000000 + Math.random() * 8999999)}`;

let host: ObjectId;
let guest: ObjectId;
let guest2: ObjectId;
let stranger: ObjectId;
let id: string;
let itemId: string;
let link: string;

async function createUser() {
  const db = await getDb();
  const { insertedId } = await db
    .collection('users')
    .insertOne({ phoneNumber: randomPhone(), createdAt: new Date() });
  return insertedId;
}

const newGathering = {
  name: 'Security test',
  date: '2030-06-15',
  time: '18:00',
  address: '1 Test St',
};

test.beforeEach(async () => {
  [host, guest, guest2, stranger] = await Promise.all([
    createUser(),
    createUser(),
    createUser(),
    createUser(),
  ]);
  const created = await call(gatheringsHandler, {
    method: 'POST',
    as: host,
    body: newGathering,
  });
  assert.equal(created.status, 201);
  id = created.body._id;

  const item = await call(itemsHandler, {
    method: 'POST',
    as: host,
    query: { id },
    body: { name: 'Salad', type: 'food' },
  });
  assert.equal(item.status, 201);
  itemId = item.body._id;

  const invite = await call(inviteHandler, { as: host, query: { id } });
  assert.equal(invite.status, 200);
  link = invite.body.hashedCode;
  for (const user of [guest, guest2]) {
    const joined = await call(joinHandler, {
      method: 'POST',
      as: user,
      query: { code: invite.body.code },
    });
    assert.equal(joined.status, 200);
  }
});

test.afterEach(async () => {
  const db = await getDb();
  const users = [host, guest, guest2, stranger];
  const gatherings = await db
    .collection('gatherings')
    .find({ hostId: { $in: users } })
    .map((g) => g._id)
    .toArray();
  await db.collection('items').deleteMany({ gatheringId: { $in: gatherings } });
  await db.collection('invites').deleteMany({ gatheringId: { $in: gatherings } });
  await db.collection('gatherings').deleteMany({ _id: { $in: gatherings } });
  await db.collection('users').deleteMany({ _id: { $in: users } });
});

test('only the host and joined guests can read a gathering', async () => {
  for (const handler of [gatheringHandler, itemsHandler]) {
    assert.equal((await call(handler, { query: { id } })).status, 401);
    assert.equal((await call(handler, { as: stranger, query: { id } })).status, 403);
    assert.equal((await call(handler, { as: guest, query: { id } })).status, 200);
    assert.equal((await call(handler, { as: host, query: { id } })).status, 200);
  }
});

test('guests who joined through an old phone invite keep access', async () => {
  const db = await getDb();
  const user = await db.collection('users').findOne({ _id: stranger });
  await db.collection('invites').insertOne({
    gatheringId: new ObjectId(id),
    phoneNumber: user!.phoneNumber,
    status: 'accepted',
  });
  assert.equal(
    (await call(gatheringHandler, { as: stranger, query: { id } })).status,
    200
  );
});

test('only the host can add items', async () => {
  const result = await call(itemsHandler, {
    method: 'POST',
    as: guest,
    query: { id },
    body: { name: 'Chips', type: 'food' },
  });
  assert.equal(result.status, 403);
});

test('claims: strangers are refused and claimed items cannot be taken over', async () => {
  const claim = (as: ObjectId, name: string) =>
    call(claimHandler, {
      method: 'POST',
      as,
      query: { id },
      body: { itemId, name },
    });

  assert.equal((await claim(stranger, 'S')).status, 403);

  const race = await Promise.all([claim(guest, 'G1'), claim(guest2, 'G2')]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);

  const [winner, loser] =
    race[0].status === 200 ? [guest, guest2] : [guest2, guest];
  assert.equal((await claim(loser, 'L')).status, 409);

  const unclaimed = await claim(winner, '');
  assert.equal(unclaimed.status, 200);
  assert.equal(unclaimed.body.claimedBy, undefined);
  assert.equal((await claim(loser, 'L')).body.claimedByName, 'L');
});

test('an item cannot be claimed through another gathering', async () => {
  const other = await call(gatheringsHandler, {
    method: 'POST',
    as: stranger,
    body: newGathering,
  });
  const result = await call(claimHandler, {
    method: 'POST',
    as: stranger,
    query: { id: other.body._id },
    body: { itemId, name: 'S' },
  });
  assert.equal(result.status, 404);
});

test('images must be inline image data', async () => {
  for (const coverImage of [
    '/etc/passwd',
    'http://169.254.169.254/',
    'data:image/svg+xml;base64,AAAA',
  ]) {
    const created = await call(gatheringsHandler, {
      method: 'POST',
      as: host,
      body: { ...newGathering, coverImage },
    });
    assert.equal(created.status, 400);
    const updated = await call(gatheringHandler, {
      method: 'PUT',
      as: host,
      query: { id },
      body: { coverImage },
    });
    assert.equal(updated.status, 400);
  }
});

test('animated background can be set to every option and cleared', async () => {
  const update = (animatedBackground: string | null) =>
    call(gatheringHandler, {
      method: 'PUT',
      as: host,
      query: { id },
      body: { animatedBackground },
    });
  assert.equal(
    (await update('rainbowSwirl')).body.animatedBackground,
    'rainbowSwirl'
  );
  assert.equal((await update(null)).body.animatedBackground, null);
  assert.equal((await update('nope')).status, 400);
});

test('malformed ids are a 400', async () => {
  const result = await call(gatheringHandler, { as: host, query: { id: 'x' } });
  assert.equal(result.status, 400);
});

test('public invite lookup takes the link token, not the short code', async () => {
  const db = await getDb();
  const invite = await db
    .collection('invites')
    .findOne({ gatheringId: new ObjectId(id) });
  const byLink = await call(inviteLookupHandler, { query: { code: link } });
  assert.equal(byLink.status, 200);
  assert.equal(byLink.body.gathering.address, newGathering.address);
  const byCode = await call(inviteLookupHandler, {
    query: { code: invite!.code },
  });
  assert.equal(byCode.status, 404);
});

test("listing uses the client's date to split upcoming and past", async () => {
  const list = (range: string, today: string) =>
    call(gatheringsHandler, { as: guest, query: { range, today } });
  assert.equal((await list('upcoming', '2030-06-15')).body.joined.length, 1);
  assert.equal((await list('past', '2030-06-15')).body.past.length, 0);
  assert.equal((await list('past', '2030-06-16')).body.past.length, 1);
});

test('tokens stop working once the account is gone', async () => {
  const db = await getDb();
  await db.collection('users').deleteOne({ _id: guest });
  assert.equal((await call(gatheringsHandler, { as: guest })).status, 401);
});

test('rate limiter blocks after the limit, including concurrent calls', async () => {
  const key = `test:${randomUUID()}`;
  const results = await Promise.all(
    Array.from({ length: 5 }, () => withinRateLimit(key, 3, 86400))
  );
  assert.equal(results.filter(Boolean).length, 3);
});

test('phone numbers are normalized before validation', () => {
  for (const input of ['(612) 555-1234', '612-555-1234', '+1 612 555 1234']) {
    assert.equal(phoneNumberSchema.parse(input), '+16125551234');
  }
  assert.equal(phoneNumberSchema.safeParse('12345').success, false);
});

test('review account logs in, and send-code creates no user', async (t) => {
  const db = await getDb();
  const phoneNumber = randomPhone();
  process.env.TEST_PHONE_NUMBER = phoneNumber;
  t.after(async () => {
    delete process.env.TEST_PHONE_NUMBER;
    delete process.env.TEST_VERIFICATION_CODE;
    await db.collection('users').deleteMany({ phoneNumber });
  });

  const sent = await call(sendCodeHandler, {
    method: 'POST',
    body: { phoneNumber },
  });
  assert.equal(sent.status, 200);
  assert.equal(await db.collection('users').countDocuments({ phoneNumber }), 0);

  process.env.TEST_VERIFICATION_CODE = '654321';
  const verified = await call(verifyCodeHandler, {
    method: 'POST',
    body: { phoneNumber, code: '654321' },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.body.user.phoneNumber, phoneNumber);
  assert.ok(verified.body.token);
});

test('dev-token is refused in production', async (t) => {
  const env = process.env as Record<string, string | undefined>;
  const before = { node: env.NODE_ENV, secret: env.RECAPTCHA_SECRET_KEY };
  t.after(() => {
    env.NODE_ENV = before.node;
    if (before.secret === undefined) delete env.RECAPTCHA_SECRET_KEY;
    else env.RECAPTCHA_SECRET_KEY = before.secret;
  });
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ success: false })
  );
  env.RECAPTCHA_SECRET_KEY = 'secret';
  env.NODE_ENV = 'production';
  assert.equal(await verifyRecaptcha('dev-token'), false);
  env.NODE_ENV = 'development';
  assert.equal(await verifyRecaptcha('dev-token'), true);
});

test('feedback email content is escaped', () => {
  assert.equal(
    escapeHtml('<a href="x">&'),
    '&lt;a href=&quot;x&quot;&gt;&amp;'
  );
});
