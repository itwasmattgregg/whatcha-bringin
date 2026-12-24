import type { Db } from 'mongodb';
import cloudinary, { IMAGE_FOLDER, publicIdFromUrl } from './cloudinary';
import { GatheringCollection } from '../models/Gathering';

// Recent uploads may belong to a gathering that is still being saved
const MIN_AGE_MS = 24 * 60 * 60 * 1000;

interface CloudinaryPage {
  resources: { public_id: string; created_at: string }[];
  next_cursor?: string;
}

/** Compare uploaded images with those used by gatherings that still exist. */
export async function findUnusedImages(
  db: Db
): Promise<{ unused: string[]; usedCount: number }> {
  // List uploads first, so an image saved in between is seen as used
  const uploaded: string[] = [];
  let cursor: string | undefined;
  do {
    const page: CloudinaryPage = await cloudinary.api.resources({
      type: 'upload',
      resource_type: 'image',
      prefix: `${IMAGE_FOLDER}/`,
      max_results: 500,
      ...(cursor ? { next_cursor: cursor } : {}),
    });
    for (const image of page.resources) {
      if (Date.now() - Date.parse(image.created_at) > MIN_AGE_MS) {
        uploaded.push(image.public_id);
      }
    }
    cursor = page.next_cursor;
  } while (cursor);

  const used = new Set<string>();
  const gatherings = db
    .collection(GatheringCollection)
    .find(
      { deletedAt: { $exists: false } },
      { projection: { image: 1, coverImage: 1 } }
    );
  for await (const gathering of gatherings) {
    for (const url of [gathering.image, gathering.coverImage]) {
      const publicId = url ? publicIdFromUrl(url) : null;
      if (publicId) {
        used.add(publicId);
      }
    }
  }

  return {
    unused: uploaded.filter((publicId) => !used.has(publicId)),
    usedCount: used.size,
  };
}
