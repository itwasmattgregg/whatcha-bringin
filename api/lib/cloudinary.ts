import { v2 as cloudinary } from 'cloudinary';

if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
  throw new Error('Cloudinary credentials are missing. Please add them to .env.local');
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const IMAGE_FOLDER = 'whatcha-bringin';

export async function uploadImage(base64Image: string): Promise<string> {
  try {
    const result = await cloudinary.uploader.upload(base64Image, {
      folder: IMAGE_FOLDER,
      resource_type: 'image',
    });
    return result.secure_url;
  } catch (error) {
    console.error('Error uploading image to Cloudinary:', error);
    throw error;
  }
}

/** Public id of an image we uploaded, or null for any other URL. */
export function publicIdFromUrl(url: string): string | null {
  const base = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`;
  if (!url.startsWith(base)) {
    return null;
  }
  const match = url
    .slice(base.length)
    .match(/^(?:v\d+\/)?([^?#]+)\.[a-z0-9]+$/i);
  return match?.[1].startsWith(`${IMAGE_FOLDER}/`) ? match[1] : null;
}

const DELETE_BATCH_SIZE = 10;

/**
 * Delete images that nothing refers to any more. Never throws: the user's
 * change is already saved, and `npm run images:cleanup` picks up leftovers.
 */
export async function deleteImages(
  urls: (string | null | undefined)[]
): Promise<void> {
  const publicIds = urls
    .map((url) => (url ? publicIdFromUrl(url) : null))
    .filter((id): id is string => id !== null);

  for (let i = 0; i < publicIds.length; i += DELETE_BATCH_SIZE) {
    await Promise.all(
      publicIds.slice(i, i + DELETE_BATCH_SIZE).map(async (publicId) => {
        try {
          // invalidate also clears copies cached on the CDN
          const { result } = await cloudinary.uploader.destroy(publicId, {
            invalidate: true,
          });
          if (result !== 'ok' && result !== 'not found') {
            throw new Error(`Unexpected result: ${result}`);
          }
        } catch (error) {
          console.error(`Failed to delete image ${publicId}:`, error);
        }
      })
    );
  }
}

export default cloudinary;

