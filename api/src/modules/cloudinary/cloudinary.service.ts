import { Injectable, Logger, BadRequestException, BadGatewayException } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { ConfigService } from '@nestjs/config';
import { PassThrough } from 'stream';

const UPLOAD_TIMEOUT_MS = 15_000;

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(private configService: ConfigService) {
    cloudinary.config({
      cloud_name: this.configService.get('cloudinary.cloudName'),
      api_key: this.configService.get('cloudinary.apiKey'),
      api_secret: this.configService.get('cloudinary.apiSecret'),
    });
  }

  async uploadFile(file: Express.Multer.File, folder = 'wego_photos'): Promise<string> {
    if (!file || !file.buffer) {
      throw new BadRequestException('Vui lòng đính kèm file ảnh hợp lệ');
    }

    if (!this.hasMatchingImageSignature(file.buffer, file.mimetype)) {
      throw new BadRequestException(
        'Nội dung file không đúng định dạng ảnh cho phép (JPEG, PNG, WebP)',
      );
    }

    return new Promise((resolve, reject) => {
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        reject(new BadGatewayException('Quá thời gian upload ảnh lên Cloudinary'));
      }, UPLOAD_TIMEOUT_MS);

      const upload = cloudinary.uploader.upload_stream(
        {
          folder,
          transformation: {
            quality: 'auto',
            fetch_format: 'auto',
            flags: 'strip_profile',
          },
        },
        (error, result) => {
          clearTimeout(timer);
          if (timedOut) return;

          if (error) {
            this.logger.error('Cloudinary upload failed', error);
            return reject(new BadGatewayException('Không thể tải ảnh lên Cloudinary'));
          }
          if (result && result.secure_url) {
            this.logger.log(`Cloudinary upload success: ${result.secure_url}`);
            resolve(result.secure_url);
          } else {
            reject(new BadGatewayException('Cloudinary không trả về URL ảnh'));
          }
        },
      );

      const bufferStream = new PassThrough();
      bufferStream.end(file.buffer);
      bufferStream.pipe(upload);
    });
  }

  async uploadFromUrl(imageUrl: string, folder = 'wego_places'): Promise<string> {
    try {
      const res = await fetch(imageUrl, {
        headers: { 'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)' },
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch image: status ${res.status}`);
      }
      const arrayBuffer = await res.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      return new Promise((resolve, reject) => {
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          reject(new BadGatewayException('Quá thời gian upload ảnh lên Cloudinary'));
        }, UPLOAD_TIMEOUT_MS);

        const upload = cloudinary.uploader.upload_stream(
          {
            folder,
            transformation: {
              quality: 'auto',
              fetch_format: 'auto',
              flags: 'strip_profile',
            },
          },
          (error, result) => {
            clearTimeout(timer);
            if (timedOut) return;

            if (error) {
              this.logger.error('Cloudinary upload from url failed', error);
              return reject(new BadGatewayException('Không thể tải ảnh lên Cloudinary'));
            }
            if (result && result.secure_url) {
              this.logger.log(`Cloudinary upload success: ${result.secure_url}`);
              resolve(result.secure_url);
            } else {
              reject(new BadGatewayException('Cloudinary không trả về URL ảnh'));
            }
          },
        );

        const bufferStream = new PassThrough();
        bufferStream.end(buffer);
        bufferStream.pipe(upload);
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`uploadFromUrl failed for ${imageUrl}: ${message}`);
      throw new BadGatewayException('Không thể tải ảnh từ URL lên Cloudinary');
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
