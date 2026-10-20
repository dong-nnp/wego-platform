import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { from, Observable, switchMap } from 'rxjs';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_MEDIA_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/quicktime',
  'video/webm',
]);

@Injectable()
export class SafeImageFileInterceptor implements NestInterceptor {
  private readonly receiveFile = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 10 },
    fileFilter: (_request, file, callback) => {
      const ext = file.originalname.split('.').pop()?.toLowerCase();
      const isAllowedExt = ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp';
      if (!ALLOWED_MIME_TYPES.has(file.mimetype) && !isAllowedExt) {
        callback(new BadRequestException('Only JPEG, PNG and WebP images are allowed'));
        return;
      }
      callback(null, true);
    },
  }).single('file');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    return from(
      new Promise<void>((resolve, reject) => {
        this.receiveFile(request, response, (error: unknown) => {
          if (!error) {
            resolve();
            return;
          }
          if (error instanceof MulterError && error.code === 'LIMIT_FILE_SIZE') {
            reject(new PayloadTooLargeException('Image must not exceed 5 MB'));
            return;
          }
          reject(
            error instanceof BadRequestException
              ? error
              : new BadRequestException('Invalid upload'),
          );
        });
      }),
    ).pipe(switchMap(() => next.handle()));
  }
}

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const tempMediaDir = path.join(os.tmpdir(), 'wego-media-uploads');
if (!fs.existsSync(tempMediaDir)) {
  try {
    fs.mkdirSync(tempMediaDir, { recursive: true });
  } catch {}
}

const mediaDiskStorage = multer.diskStorage({
  destination: (_request, _file, callback) => {
    callback(null, tempMediaDir);
  },
  filename: (_request, file, callback) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `upload-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    callback(null, uniqueName);
  },
});

@Injectable()
export class SafeMediaFileInterceptor implements NestInterceptor {
  private readonly receiveFile = multer({
    storage: mediaDiskStorage,
    limits: { fileSize: MAX_MEDIA_BYTES, files: 1, fields: 10 },
    fileFilter: (_request, file, callback) => {
      const ext = file.originalname.split('.').pop()?.toLowerCase();
      const isAllowedExt =
        ext === 'jpg' ||
        ext === 'jpeg' ||
        ext === 'png' ||
        ext === 'webp' ||
        ext === 'mp4' ||
        ext === 'mov' ||
        ext === 'webm';

      if (!ALLOWED_MEDIA_MIME_TYPES.has(file.mimetype) && !isAllowedExt) {
        callback(
          new BadRequestException(
            'Chỉ chấp nhận file ảnh (JPEG, PNG, WebP) hoặc video (MP4, MOV, WebM)',
          ),
        );
        return;
      }
      callback(null, true);
    },
  }).single('file');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    return from(
      new Promise<void>((resolve, reject) => {
        this.receiveFile(request, response, (error: unknown) => {
          if (!error) {
            resolve();
            return;
          }
          if (error instanceof MulterError && error.code === 'LIMIT_FILE_SIZE') {
            reject(new PayloadTooLargeException('Tập tin không được vượt quá 50 MB'));
            return;
          }
          reject(
            error instanceof BadRequestException
              ? error
              : new BadRequestException('Tập tin tải lên không hợp lệ'),
          );
        });
      }),
    ).pipe(switchMap(() => next.handle()));
  }
}
