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
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Injectable()
export class SafeImageFileInterceptor implements NestInterceptor {
  private readonly receiveFile = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0 },
    fileFilter: (_request, file, callback) => {
      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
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
