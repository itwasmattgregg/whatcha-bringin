import { ObjectId } from 'mongodb';

export interface User {
  _id?: ObjectId;
  phoneNumber?: string; // Only on accounts from when sign-in used phone numbers
  createdAt: Date;
  sessionHashes?: string[]; // One per signed-in device
  recoveryKeyHashes?: string[]; // One per backup file
  legacyTokensRevoked?: boolean;
}

export const UserCollection = 'users';
