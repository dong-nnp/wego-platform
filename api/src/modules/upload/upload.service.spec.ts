import { Writable } from 'node:stream';

import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UploadPurpose } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { CloudinaryClient } from './cloudinary.provider';
import { UploadService } from './upload.service';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);

describe('UploadService', () => {
  let service: UploadService;
  let prisma: { uploadAsset: { create: jest.Mock } };
  let uploadStream: jest.Mock;
  let destroy: jest.Mock;

  beforeEach(() => {
    prisma = { uploadAsset: { create: jest.fn().mockResolvedValue({}) } };
    destroy = jest.fn().mockResolvedValue({ result: 'ok' });
    uploadStream = jest.fn((_options, callback) => {
      return new Writable({
        write(_chunk, _encoding, done) {
          done();
        },
        final(done) {
          callback(undefined, {
            public_id: 'wego/avatars/public-id',
            secure_url: 'https://res.cloudinary.com/test/avatar.jpg',
            width: 256,
            height: 256,
            bytes: 4,
            format: 'jpg',
          });
          done();
        },
      });
    });
    const cloudinary = { uploader: { upload_stream: uploadStream, destroy } };
    const config = { get: jest.fn(() => 'wego-test') };

    service = new UploadService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
      cloudinary as unknown as CloudinaryClient,
    );
  });

  it('requires a file', async () => {
    await expect(service.uploadImage(1, UploadPurpose.AVATAR)).rejects.toThrow(BadRequestException);
  });

  it('rejects a MIME type whose content has the wrong signature', async () => {
    const file = { mimetype: 'image/jpeg', buffer: Buffer.from('not-an-image') };

    await expect(
      service.uploadImage(1, UploadPurpose.AVATAR, file as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
    expect(uploadStream).not.toHaveBeenCalled();
  });

  it('uploads a supported image and stores ownership metadata', async () => {
    const file = { mimetype: 'image/jpeg', buffer: jpeg } as Express.Multer.File;

    await expect(service.uploadImage(1, UploadPurpose.AVATAR, file)).resolves.toEqual({
      url: 'https://res.cloudinary.com/test/avatar.jpg',
    });
    expect(prisma.uploadAsset.create).toHaveBeenCalledWith({
      data: {
        userId: 1,
        publicId: 'wego/avatars/public-id',
        secureUrl: 'https://res.cloudinary.com/test/avatar.jpg',
        purpose: UploadPurpose.AVATAR,
        width: 256,
        height: 256,
        bytes: 4,
        format: 'jpg',
      },
    });
  });

  it('deletes the cloud asset if metadata persistence fails', async () => {
    prisma.uploadAsset.create.mockRejectedValue(new Error('database down'));
    const file = { mimetype: 'image/jpeg', buffer: jpeg } as Express.Multer.File;

    await expect(service.uploadImage(1, UploadPurpose.AVATAR, file)).rejects.toThrow(
      'database down',
    );
    expect(destroy).toHaveBeenCalledWith('wego/avatars/public-id', {
      resource_type: 'image',
      invalidate: true,
    });
  });

  it('rejects with 429 TooManyRequests when active uploads exceed MAX_CONCURRENT_UPLOADS', async () => {
    // Manually simulate active uploads at limit
    (UploadService as any).activeUploads = 5;
    const file = { mimetype: 'image/jpeg', buffer: jpeg } as Express.Multer.File;

    await expect(service.uploadImage(1, UploadPurpose.AVATAR, file)).rejects.toThrow(
      'Hệ thống đang xử lý nhiều lượt tải lên đồng thời. Vui lòng thử lại sau vài giây.',
    );

    // Reset back
    (UploadService as any).activeUploads = 0;
  });
});
