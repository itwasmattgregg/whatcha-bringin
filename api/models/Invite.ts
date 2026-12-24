import { ObjectId } from 'mongodb';

export interface Invite {
  _id?: ObjectId;
  gatheringId: ObjectId;
  status: 'pending' | 'accepted' | 'declined';
  code?: string;
  hashedCode?: string;
  createdAt: Date;
  acceptedUserIds?: ObjectId[];
}

export const InviteCollection = 'invites';
