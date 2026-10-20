import * as fs from 'fs';
import { Readable } from 'stream';
import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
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

const UPLOAD_TIMEOUT_MS = 30_000;
const PURPOSE_FOLDER: Record<UploadPurpose, string> = {
  [UploadPurpose.AVATAR]: 'avatars',
  [UploadPurpose.REVIEW]: 'reviews',
  [UploadPurpose.POST_COVER]: 'post-covers',
  [UploadPurpose.POST_MEDIA]: 'post-media',
};

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  /** Giới hạn số lượng upload xử lý đồng thời trên server để tránh bão tài nguyên */
  private static activeUploads = 0;
  private static readonly MAX_CONCURRENT_UPLOADS = 5;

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
    const res = await this.uploadMedia(userId, purpose, file);
    return { url: res.url };
  }

  async uploadMedia(
    userId: number,
    purpose: UploadPurpose,
    file?: Express.Multer.File,
  ): Promise<UploadImageResponseDto> {
    if (!file) {
      throw new BadRequestException('File đính kèm không được để trống');
    }

    if (UploadService.activeUploads >= UploadService.MAX_CONCURRENT_UPLOADS) {
      if (file.path) {
        fs.promises.unlink(file.path).catch(() => {});
      }
      throw new HttpException(
        'Hệ thống đang xử lý nhiều lượt tải lên đồng thời. Vui lòng thử lại sau vài giây.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    UploadService.activeUploads++;

    try {
      const isVideo = file.mimetype.startsWith('video/');
      const isImage = file.mimetype.startsWith('image/');

      if (!isImage && !isVideo) {
        throw new BadRequestException('Chỉ chấp nhận file ảnh hoặc video');
      }

      if (isImage) {
        let headerBuf: Buffer;
        if (file.buffer) {
          headerBuf = file.buffer;
        } else if (file.path) {
          const fd = await fs.promises.open(file.path, 'r');
          headerBuf = Buffer.alloc(16);
          await fd.read(headerBuf, 0, 16, 0);
          await fd.close();
        } else {
          throw new BadRequestException('Dữ liệu file không hợp lệ');
        }

        if (!this.hasMatchingImageSignature(headerBuf, file.mimetype)) {
          throw new BadRequestException('File không khớp với định dạng ảnh hợp lệ (JPEG, PNG, WebP)');
        }

        const uploaded = await this.uploadToCloudinary(file, purpose);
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
          await this.destroyQuietly(uploaded.public_id, 'image');
          throw error;
        }

        return {
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          mediaType: 'IMAGE',
        };
      } else {
        // Xử lý Video (tối đa 50MB, thời lượng <= 60s)
        const fileSize = file.size ?? file.buffer?.length ?? 0;
        if (fileSize > 50 * 1024 * 1024) {
          throw new BadRequestException('Video không được vượt quá 50 MB');
        }

        const uploaded = await this.uploadVideoToCloudinary(file, purpose);

        // Kiểm tra thời lượng video (nếu Cloudinary trả về duration)
        if (uploaded.duration && uploaded.duration > 65) {
          await this.destroyQuietly(uploaded.public_id, 'video');
          throw new BadRequestException('Thời lượng video không được vượt quá 60 giây');
        }

        const thumbnailUrl = uploaded.secure_url.replace(/\.[^/.]+$/, '.jpg');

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
          await this.destroyQuietly(uploaded.public_id, 'video');
          throw error;
        }

        return {
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          mediaType: 'VIDEO',
          thumbnailUrl,
        };
      }
    } finally {
      UploadService.activeUploads--;
      // Luôn dọn dẹp file tạm trên đĩa sau khi hoàn thành hoặc có lỗi
      if (file.path) {
        fs.promises.unlink(file.path).catch(() => {});
      }
    }
  }

  private uploadToCloudinary(
    file: Express.Multer.File,
    purpose: UploadPurpose,
  ): Promise<UploadApiResponse> {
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

      // Stream trực tiếp từ file trên đĩa (tiết kiệm tối đa RAM), hoặc từ buffer nếu có
      if (file.path) {
        const fileStream = fs.createReadStream(file.path);
        fileStream.on('error', (err) => {
          clearTimeout(timer);
          reject(new BadGatewayException(`Lỗi đọc tập tin tạm: ${err.message}`));
        });
        fileStream.pipe(stream);
      } else if (file.buffer) {
        const bufferStream = Readable.from(file.buffer);
        bufferStream.pipe(stream);
      } else {
        clearTimeout(timer);
        reject(new BadRequestException('Không tìm thấy nội dung tập tin để tải lên'));
      }
    });
  }

  private uploadVideoToCloudinary(
    file: Express.Multer.File,
    purpose: UploadPurpose,
  ): Promise<UploadApiResponse> {
    const root = this.config.get<string>('cloudinary.uploadFolder') ?? 'wego';

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        stream.destroy(new Error('Cloudinary video upload timed out'));
        reject(new BadGatewayException('Tải video lên máy chủ quá thời gian quy định'));
      }, UPLOAD_TIMEOUT_MS);

      const stream = this.cloudinary.uploader.upload_stream(
        {
          resource_type: 'video',
          folder: `${root}/${PURPOSE_FOLDER[purpose]}`,
          allowed_formats: ['mp4', 'mov', 'webm'],
          unique_filename: true,
          use_filename: false,
          overwrite: false,
          timeout: UPLOAD_TIMEOUT_MS,
        },
        (error?: UploadApiErrorResponse, result?: UploadApiResponse) => {
          clearTimeout(timer);
          if (error || !result?.secure_url || !result.public_id) {
            reject(new BadGatewayException('Không thể tải video lên dịch vụ lưu trữ'));
            return;
          }
          resolve(result);
        },
      );

      // Stream trực tiếp từ file trên đĩa (tiết kiệm tối đa RAM), hoặc từ buffer nếu có
      if (file.path) {
        const fileStream = fs.createReadStream(file.path);
        fileStream.on('error', (err) => {
          clearTimeout(timer);
          reject(new BadGatewayException(`Lỗi đọc tập tin video tạm: ${err.message}`));
        });
        fileStream.pipe(stream);
      } else if (file.buffer) {
        const bufferStream = Readable.from(file.buffer);
        bufferStream.pipe(stream);
      } else {
        clearTimeout(timer);
        reject(new BadRequestException('Không tìm thấy nội dung video để tải lên'));
      }
    });
  }

  private async destroyQuietly(
    publicId: string,
    resourceType: 'image' | 'video' = 'image',
  ): Promise<void> {
    try {
      await this.cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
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
