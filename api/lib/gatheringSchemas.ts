import { z } from 'zod';

// Keep in sync with ANIMATED_BACKGROUNDS in
// mobile/src/components/AnimatedBackgrounds.tsx
export const ANIMATED_BACKGROUNDS = [
  'confetti',
  'stars',
  'waves',
  'gradient',
  'particles',
  'rainbow',
  'rainbowSwirl',
  'aurora',
  'bubbles',
  'sparkles',
  'cosmic',
] as const;

// Only inline image data is accepted. Cloudinary's uploader treats any other
// string as a remote URL or a path on this server's filesystem.
const imageDataSchema = z
  .string()
  .regex(
    /^data:image\/(jpeg|jpg|png|webp|gif|heic|heif);base64,/,
    'Image must be base64 image data'
  );

const nameSchema = z.string().trim().min(1, 'Name is required').max(200);
const addressSchema = z.string().trim().min(1, 'Address is required').max(500);
const dateSchema = z.iso.date();
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM');

export const createGatheringSchema = z.object({
  name: nameSchema,
  image: imageDataSchema.optional(),
  coverImage: imageDataSchema.optional(),
  animatedBackground: z.enum(ANIMATED_BACKGROUNDS).optional(),
  date: dateSchema,
  time: timeSchema,
  address: addressSchema,
});

export const updateGatheringSchema = z.object({
  name: nameSchema.optional(),
  date: dateSchema.optional(),
  time: timeSchema.optional(),
  address: addressSchema.optional(),
  coverImage: imageDataSchema.optional(),
  // null clears the background
  animatedBackground: z.enum(ANIMATED_BACKGROUNDS).nullable().optional(),
  removeCoverImage: z.boolean().optional(),
});
