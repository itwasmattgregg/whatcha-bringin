import { ObjectId } from 'mongodb';

export interface User {
  _id?: ObjectId;
  createdAt: Date;
  sessionHashes?: string[]; // One per signed-in device
  recoveryKeyHashes?: string[]; // One per backup file
  legacyTokensRevoked?: boolean;
}

export const UserCollection = 'users';
