import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';

export const CLOUDINARY_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;
export type CloudinaryImageMimeType = (typeof CLOUDINARY_IMAGE_MIME_TYPES)[number];
export type UploadedCloudinaryImage = { secureUrl: string; publicId: string; bytes: number; format: string };
export type InMemoryImage = { buffer: Buffer; mimetype: string };

const mimeExtensions: Record<CloudinaryImageMimeType, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif',
};

@Injectable()
export class CloudinaryService {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  constructor(config: ConfigService) {
    this.cloudName = config.get<string>('CLOUDINARY_CLOUD_NAME')?.trim() ?? '';
    this.apiKey = config.get<string>('CLOUDINARY_API_KEY')?.trim() ?? '';
    this.apiSecret = config.get<string>('CLOUDINARY_API_SECRET')?.trim() ?? '';
    if (this.cloudName && this.apiKey && this.apiSecret) {
      cloudinary.config({ cloud_name: this.cloudName, api_key: this.apiKey, api_secret: this.apiSecret, secure: true });
    }
  }

  async uploadImage(file: InMemoryImage, folder: string): Promise<UploadedCloudinaryImage> {
    this.assertConfigured();
    this.validateImage(file);
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const upload = cloudinary.uploader.upload_stream({
        folder,
        public_id: randomUUID(),
        resource_type: 'image',
        overwrite: false,
        unique_filename: false,
        use_filename: false,
        allowed_formats: Object.values(mimeExtensions),
      }, (error, response) => {
        if (error || !response) reject(new ServiceUnavailableException('Cloudinary could not store this image'));
        else resolve(response);
      });
      Readable.from([file.buffer]).pipe(upload);
    });
    if (!result.secure_url.startsWith('https://') || !result.public_id) throw new ServiceUnavailableException('Cloudinary returned incomplete image metadata');
    return { secureUrl: result.secure_url, publicId: result.public_id, bytes: result.bytes, format: result.format };
  }

  async uploadImages(files: InMemoryImage[], folder: string): Promise<UploadedCloudinaryImage[]> {
    const results = await Promise.allSettled(files.map((file) => this.uploadImage(file, folder)));
    const uploaded = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed?.status === 'rejected') {
      await Promise.allSettled(uploaded.map((image) => this.deleteImage(image.publicId)));
      throw failed.reason;
    }
    return uploaded;
  }

  async deleteImage(publicId: string): Promise<void> {
    this.assertConfigured();
    const normalizedId = publicId.trim();
    if (!normalizedId.startsWith('agri-one/')) throw new BadRequestException('The image public_id is outside the Agri-One media folders');
    const result = await cloudinary.uploader.destroy(normalizedId, { resource_type: 'image', invalidate: true });
    if (result.result !== 'ok' && result.result !== 'not found') throw new ServiceUnavailableException('Cloudinary could not delete this image');
  }

  validateImage(file: InMemoryImage): void {
    if (!CLOUDINARY_IMAGE_MIME_TYPES.includes(file.mimetype as CloudinaryImageMimeType)) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image');
    if (!file.buffer.length) throw new BadRequestException('The uploaded image is empty');
    if (file.buffer.length > 5 * 1024 * 1024) throw new BadRequestException('Each image must be 5 MB or smaller');
    const validSignature = file.mimetype === 'image/jpeg'
      ? file.buffer.subarray(0, 3).toString('hex') === 'ffd8ff'
      : file.mimetype === 'image/png'
        ? file.buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        : file.mimetype === 'image/webp'
          ? file.buffer.subarray(0, 4).toString() === 'RIFF' && file.buffer.subarray(8, 12).toString() === 'WEBP'
          : file.buffer.subarray(4, 12).toString().includes('ftyp') && /avif|avis/.test(file.buffer.subarray(8, 16).toString());
    if (!validSignature) throw new BadRequestException('The image contents do not match the selected file type');
  }

  private assertConfigured(): void {
    if (!this.cloudName || !this.apiKey || !this.apiSecret) throw new ServiceUnavailableException('Cloudinary image storage is not configured on the backend');
  }
}
