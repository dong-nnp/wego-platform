import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UploadPurpose } from '@prisma/client';
import type { UploadApiErrorResponse, UploadApiResponse } from 'cloudinary';

import { PrismaService } from '../../prisma/prisma.service';
import { CLOUDINARY_CLIENT } from './cloudinary.provider';
import type { CloudinaryClient } from './cloudinary.provider';
import { UploadImageResponseDto } from './dto/upload-image-response.dto';

const UPLOAD_TIMEOUT_MS = 15_000;
const PURPOSE_FOLDER: Record<UploadPurpose, string> = {
  [UploadPurpose.AVATAR]: 'avatars',
  [UploadPurpose.REVIEW]: 'reviews',
  [UploadPurpose.POST_COVER]: 'post-covers',
};

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(CLOUDINARY_CLIENT) private readonly cloudinary: CloudinaryClient,
  ) {}

  async uploadImage(
    userId: number,
    purpose: UploadPurpose,
    file?: Express.Multer.File,
  ): Promise<UploadImageResponseDto> {
    if (!file) {
      throw new BadRequestException('Image file is required in the file field');
    }
    if (!this.hasMatchingImageSignature(file.buffer, file.mimetype)) {
      throw new BadRequestException('File content does not match a supported image format');
    }

    const uploaded = await this.uploadToCloudinary(file.buffer, purpose);
    try {
      await this.prisma.uploadAsset.create({
        data: {
          userId,
          publicId: uploaded.public_id,
          secureUrl: uploaded.secure_url,
          purpose,
          width: uploaded.width,
          height: uploaded.height,
          bytes: uploaded.bytes,
          format: uploaded.format,
        },
      });
    } catch (error) {
      await this.destroyQuietly(uploaded.public_id);
      throw error;
    }

    return { url: uploaded.secure_url };
  }

  private uploadToCloudinary(buffer: Buffer, purpose: UploadPurpose): Promise<UploadApiResponse> {
    const root = this.config.get<string>('cloudinary.uploadFolder') ?? 'wego';

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        stream.destroy(new Error('Cloudinary upload timed out'));
        reject(new BadGatewayException('Image upload service timed out'));
      }, UPLOAD_TIMEOUT_MS);

      const stream = this.cloudinary.uploader.upload_stream(
        {
          resource_type: 'image',
          folder: `${root}/${PURPOSE_FOLDER[purpose]}`,
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
          unique_filename: true,
          use_filename: false,
          overwrite: false,
          timeout: UPLOAD_TIMEOUT_MS,
          transformation: {
            width: purpose === UploadPurpose.AVATAR ? 1024 : 2048,
            height: purpose === UploadPurpose.AVATAR ? 1024 : 2048,
            crop: 'limit',
            quality: 'auto',
            fetch_format: 'auto',
            flags: 'strip_profile',
          },
        },
        (error?: UploadApiErrorResponse, result?: UploadApiResponse) => {
          clearTimeout(timer);
          if (error || !result?.secure_url || !result.public_id) {
            reject(new BadGatewayException('Could not upload image'));
            return;
          }
          resolve(result);
        },
      );

      stream.end(buffer);
    });
  }

  private async destroyQuietly(publicId: string): Promise<void> {
    try {
      await this.cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });
    } catch (error) {
      this.logger.error(
        `Could not clean up Cloudinary asset ${publicId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private hasMatchingImageSignature(buffer: Buffer, mimeType: string): boolean {
    if (mimeType === 'image/jpeg') {
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return (
        buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      );
    }
    if (mimeType === 'image/webp') {
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  }
}
