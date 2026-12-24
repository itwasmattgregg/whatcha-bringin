/**
 * Lists Cloudinary images that no gathering uses. Pass --delete to delete them.
 * Images used by a different database look unused, so check the output first.
 */
import cloudinary from '../lib/cloudinary';
import { getClient, getDb } from '../lib/db';
import { findUnusedImages } from '../lib/unusedImages';

const BATCH_SIZE = 100; // Cloudinary's limit per call

async function main() {
  const db = await getDb();
  const { unused, usedCount } = await findUnusedImages(db);

  unused.forEach((publicId) => console.log(publicId));
  console.log(
    `Database "${db.databaseName}" uses ${usedCount} images. ` +
      `Cloudinary account "${process.env.CLOUDINARY_CLOUD_NAME}" has ${unused.length} unused.`
  );

  if (!process.argv.includes('--delete')) {
    console.log('Nothing deleted. Run again with --delete to delete them.');
    return;
  }
  if (unused.length > 0 && usedCount === 0) {
    throw new Error(
      'This database uses no images at all, so it is probably the wrong one. Nothing deleted.'
    );
  }

  let deleted = 0;
  for (let i = 0; i < unused.length; i += BATCH_SIZE) {
    const result: { deleted: Record<string, string> } =
      await cloudinary.api.delete_resources(unused.slice(i, i + BATCH_SIZE), {
        invalidate: true,
      });
    deleted += Object.values(result.deleted).filter(
      (status) => status === 'deleted'
    ).length;
  }
  console.log(`Deleted ${deleted} of ${unused.length} images.`);
}

main()
  .catch((error) => {
    console.error('Image cleanup failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => (await getClient()).close());
