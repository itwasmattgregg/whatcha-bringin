import type { NextApiResponse } from 'next';
import { getDb } from '../../../lib/db';
import { withAuth, AuthenticatedRequest } from '../../../lib/middleware';
import { deleteImages, uploadImage } from '../../../lib/cloudinary';
import type { Gathering } from '../../../models/Gathering';
import { GatheringCollection } from '../../../models/Gathering';
import { canAccessGathering } from '../../../lib/access';
import { updateGatheringSchema } from '../../../lib/gatheringSchemas';
import { parseObjectId } from '../../../lib/objectId';
import { z } from 'zod';

// Configure body parser for larger payloads (images)
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  const gatheringId = parseObjectId(req.query.id);
  
  if (!gatheringId) {
    return res.status(400).json({ error: 'Invalid gathering ID' });
  }
  
  try {
    const db = await getDb();
    const gatherings = db.collection(GatheringCollection);
    const gatheringFilter = { _id: gatheringId, deletedAt: { $exists: false } };
    
    if (req.method === 'GET') {
      const gathering = await gatherings.findOne(gatheringFilter);
      
      if (!gathering) {
        return res.status(404).json({ error: 'Gathering not found' });
      }
      
      if (!(await canAccessGathering(db, gathering, parseObjectId(req.userId)!))) {
        return res.status(403).json({ error: 'You have not joined this gathering' });
      }
      
      return res.status(200).json(gathering);
    }
    
    if (req.method === 'PUT') {
      const gathering = await gatherings.findOne(gatheringFilter);
      
      if (!gathering) {
        return res.status(404).json({ error: 'Gathering not found' });
      }
      
      if (gathering.hostId.toString() !== req.userId) {
        return res.status(403).json({ error: 'Only the host can update this gathering' });
      }
      
      const updates = updateGatheringSchema.parse(req.body);
      const updateData: Partial<Gathering> & { updatedAt: Date } = {
        updatedAt: new Date(),
      };
      
      // Handle regular fields
      if (updates.name !== undefined) updateData.name = updates.name;
      if (updates.date !== undefined) updateData.date = updates.date;
      if (updates.time !== undefined) updateData.time = updates.time;
      if (updates.address !== undefined) updateData.address = updates.address;
      if (updates.animatedBackground !== undefined) updateData.animatedBackground = updates.animatedBackground;
      
      // Handle cover image
      if (updates.removeCoverImage) {
        updateData.coverImage = null;
      } else if (updates.coverImage) {
        // Upload new cover image to Cloudinary
        const imageUrl = await uploadImage(updates.coverImage);
        updateData.coverImage = imageUrl;
      }
      
      // The pre-update document has the image this update actually replaced
      const previous = await gatherings.findOneAndUpdate(
        gatheringFilter,
        { $set: updateData },
        { returnDocument: 'before' }
      );
      if (updateData.coverImage !== undefined) {
        // If the gathering was deleted meanwhile, it's the new image that's unused
        await deleteImages([
          previous ? previous.coverImage : updateData.coverImage,
        ]);
      }
      
      const updatedGathering = await gatherings.findOne(gatheringFilter);
      return res.status(200).json(updatedGathering);
    }
    
    if (req.method === 'DELETE') {
      const gathering = await gatherings.findOne(gatheringFilter);
      
      if (!gathering) {
        return res.status(404).json({ error: 'Gathering not found' });
      }
      
      if (gathering.hostId.toString() !== req.userId) {
        return res.status(403).json({ error: 'Only the host can delete this gathering' });
      }
      const deleted = await gatherings.findOneAndUpdate(
        gatheringFilter,
        {
          $set: {
            deletedAt: new Date(),
            updatedAt: new Date(),
            image: null,
            coverImage: null,
          },
        },
        { returnDocument: 'before' }
      );
      await deleteImages([deleted?.image, deleted?.coverImage]);
      return res.status(200).json({ success: true });
    }
    
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid request', details: error.issues });
    }
    console.error('Error handling gathering:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

export default withAuth(handler);

