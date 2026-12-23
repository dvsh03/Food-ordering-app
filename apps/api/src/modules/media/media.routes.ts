import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireManager } from '../../middleware/auth.js';
import { AppError } from '../../utils/app-error.js';
import { asyncHandler } from '../../utils/async-handler.js';

const signUploadSchema = z.object({
  folder: z.enum(['menu', 'logo', 'attendance']).default('menu'),
});

export const adminMediaRouter = Router();

adminMediaRouter.post(
  '/sign',
  requireManager,
  asyncHandler(async (req, res) => {
    if (
      !env.CLOUDINARY_CLOUD_NAME ||
      !env.CLOUDINARY_API_KEY ||
      !env.CLOUDINARY_API_SECRET
    ) {
      throw new AppError(
        503,
        'MEDIA_NOT_CONFIGURED',
        'Cloudinary upload credentials are not configured on the server.'
      );
    }

    const { folder } = signUploadSchema.parse(req.body ?? {});
    const timestamp = Math.floor(Date.now() / 1000);
    const targetFolder = `food-platform/${req.staff!.restaurant_id}/${folder}`;

    // Cloudinary signature: SHA-1 of sorted query params + api_secret
    const paramsToSign = `folder=${targetFolder}&timestamp=${timestamp}`;
    const signature = crypto
      .createHash('sha1')
      .update(`${paramsToSign}${env.CLOUDINARY_API_SECRET}`)
      .digest('hex');

    res.status(200).json({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      timestamp,
      folder: targetFolder,
      signature,
      upload_url: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    });
  })
);
