import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';
import { CLOUDINARY_IMAGE_MIME_TYPES } from './cloudinary.service';

export function imageUploadOptions(maxFiles = 1, maxFileSize = 5 * 1024 * 1024) {
  return {
    storage: memoryStorage(),
    limits: { files: maxFiles, fileSize: maxFileSize, fields: 5, fieldSize: 4096 },
    fileFilter: (_request: unknown, file: { mimetype: string }, callback: (error: Error | null, acceptFile: boolean) => void) => {
      if (!CLOUDINARY_IMAGE_MIME_TYPES.includes(file.mimetype as (typeof CLOUDINARY_IMAGE_MIME_TYPES)[number])) {
        callback(new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image'), false);
        return;
      }
      callback(null, true);
    },
  };
}
