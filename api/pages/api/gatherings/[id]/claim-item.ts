import type { NextApiResponse } from 'next';
import { getDb } from '../../../../lib/db';
import { withAuth, AuthenticatedRequest } from '../../../../lib/middleware';
import { ItemCollection } from '../../../../models/Item';
import { GatheringCollection } from '../../../../models/Gathering';
import { canAccessGathering } from '../../../../lib/access';
import { parseObjectId } from '../../../../lib/objectId';
import { z } from 'zod';

const claimItemSchema = z.object({
  itemId: z.string(),
  name: z.string().max(100).optional(), // Optional for unclaiming, required for claiming (checked in handler)
  customDescription: z.string().max(500).optional(),
});

async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  
  try {
    const { itemId, name, customDescription } = claimItemSchema.parse(req.body);
    const gatheringId = parseObjectId(req.query.id);
    const itemObjectId = parseObjectId(itemId);
    const userId = parseObjectId(req.userId)!;
    
    if (!gatheringId || !itemObjectId) {
      return res.status(400).json({ error: 'Invalid gathering or item ID' });
    }
    
    const db = await getDb();
    const items = db.collection(ItemCollection);
    
    const gathering = await db.collection(GatheringCollection).findOne({
      _id: gatheringId,
      deletedAt: { $exists: false },
    });
    
    if (!gathering) {
      return res.status(404).json({ error: 'Gathering not found' });
    }
    
    if (!(await canAccessGathering(db, gathering, userId))) {
      return res.status(403).json({ error: 'You have not joined this gathering' });
    }
    
    const item = await items.findOne({ _id: itemObjectId, gatheringId });
    
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }
    
    // If already claimed by this user, unclaim it
    if (item.claimedBy && userId.equals(item.claimedBy)) {
      await items.updateOne(
        { _id: itemObjectId, claimedBy: userId },
        { $unset: { claimedBy: '', claimedByName: '', customDescription: '' } }
      );
      return res.status(200).json(await items.findOne({ _id: itemObjectId }));
    }
    
    // Claim the item - name is required for claiming
    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'Name is required to claim an item' });
    }
    
    // Matching on claimedBy keeps two guests from claiming the same item
    const claimedItem = await items.findOneAndUpdate(
      { _id: itemObjectId, claimedBy: null },
      {
        $set: {
          claimedBy: userId,
          claimedByName: name.trim(),
          ...(customDescription ? { customDescription } : {}),
        },
      },
      { returnDocument: 'after' }
    );
    
    if (!claimedItem) {
      return res.status(409).json({ error: 'Someone already claimed this item' });
    }
    
    return res.status(200).json(claimedItem);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid request', details: error.issues });
    }
    console.error('Error claiming item:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

export default withAuth(handler);

