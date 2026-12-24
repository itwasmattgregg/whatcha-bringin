import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { ObjectId, type Db, type WithId } from 'mongodb';
import { UserCollection, type User } from '../models/User';
import { parseObjectId } from './objectId';

const SESSION_PREFIX = 'wbs_';
const RECOVERY_PREFIX = 'wbr_';
const MAX_SESSIONS = 20;
const MAX_RECOVERY_KEYS = 20;

/**
 * Accounts have no password or phone number: whoever holds a session token or
 * recovery key owns the account. Both are 256 random bits, so they can't be
 * guessed, and only their hashes are stored. (A fast hash is fine for random
 * keys; slow hashes are for passwords people choose.)
 */
function generateKey(prefix: string): string {
  return prefix + crypto.randomBytes(32).toString('base64url');
}

function hashKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

export interface Session {
  user: WithId<User>;
  /** null for sign-ins from when accounts used phone numbers */
  sessionHash: string | null;
}

export function toClientUser(user: WithId<User>) {
  return { _id: user._id.toString(), createdAt: user.createdAt };
}

export async function createAccount(db: Db) {
  const token = generateKey(SESSION_PREFIX);
  const user: WithId<User> = {
    _id: new ObjectId(),
    createdAt: new Date(),
    sessionHashes: [hashKey(token)],
  };
  await db.collection<User>(UserCollection).insertOne(user);
  return { token, user: toClientUser(user) };
}

/** Add a session to an existing account. */
export async function createSession(db: Db, userId: ObjectId) {
  return addSession(db, { _id: userId });
}

/** Sign in with a recovery key. Returns null if no account has that key. */
export async function restoreAccount(db: Db, recoveryKey: string) {
  if (!recoveryKey.startsWith(RECOVERY_PREFIX)) {
    return null;
  }
  return addSession(db, { recoveryKeyHashes: hashKey(recoveryKey) });
}

async function addSession(
  db: Db,
  filter: { _id: ObjectId } | { recoveryKeyHashes: string }
) {
  const token = generateKey(SESSION_PREFIX);
  const user = await db.collection<User>(UserCollection).findOneAndUpdate(
    filter,
    {
      $push: {
        sessionHashes: { $each: [hashKey(token)], $slice: -MAX_SESSIONS },
      },
    },
    { returnDocument: 'after' }
  );
  return user && { token, user: toClientUser(user) };
}

/**
 * Create a recovery key. With `replaceExisting`, earlier keys stop working and
 * every other device is signed out, in case an old backup was exposed.
 */
export async function createRecoveryKey(
  db: Db,
  userId: ObjectId,
  sessionHash: string,
  replaceExisting: boolean
): Promise<string | null> {
  const recoveryKey = generateKey(RECOVERY_PREFIX);
  const recoveryKeyHash = hashKey(recoveryKey);
  const result = await db.collection<User>(UserCollection).updateOne(
    { _id: userId, sessionHashes: sessionHash },
    replaceExisting
      ? {
          $set: {
            recoveryKeyHashes: [recoveryKeyHash],
            sessionHashes: [sessionHash],
            legacyTokensRevoked: true,
          },
        }
      : {
          $push: {
            recoveryKeyHashes: {
              $each: [recoveryKeyHash],
              $slice: -MAX_RECOVERY_KEYS,
            },
          },
        }
  );
  return result.matchedCount ? recoveryKey : null;
}

/** Look up who a bearer token belongs to. */
export async function findSession(
  db: Db,
  token: string
): Promise<Session | null> {
  const users = db.collection<User>(UserCollection);

  if (token.startsWith(SESSION_PREFIX)) {
    const sessionHash = hashKey(token);
    const user = await users.findOne({ sessionHashes: sessionHash });
    return user && { user, sessionHash };
  }

  const userId = verifyLegacyToken(token);
  const user =
    userId &&
    (await users.findOne({ _id: userId, legacyTokensRevoked: { $ne: true } }));
  return user ? { user, sessionHash: null } : null;
}

/**
 * 30-day JWTs from phone sign-in. The app swaps them for a session token when
 * it opens. Remove this, and JWT_SECRET, once the last ones have expired.
 */
function verifyLegacyToken(token: string): ObjectId | null {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return null;
  }
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    return typeof decoded === 'string' ? null : parseObjectId(decoded.userId);
  } catch {
    return null;
  }
}
