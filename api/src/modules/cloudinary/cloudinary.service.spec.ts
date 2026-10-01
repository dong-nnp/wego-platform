import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CloudinaryService } from './cloudinary.service';

describe('CloudinaryService', () => {
  let service: CloudinaryService;
  let configService: jest.Mocked<ConfigService>;

  beforeEach(() => {
    configService = {
      get: jest.fn().mockImplementation((key: string) => {
        if (key === 'cloudinary.cloudName') return 'test-cloud';
        if (key === 'cloudinary.apiKey') return 'test-key';
        if (key === 'cloudinary.apiSecret') return 'test-secret';
        return null;
      }),
    } as any;

    service = new CloudinaryService(configService);
  });

  describe('uploadFile', () => {
    it('throws BadRequestException when file is missing', async () => {
      await expect(service.uploadFile(null as any)).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when file buffer does not match image signature', async () => {
      const invalidFile = {
        buffer: Buffer.from('not-an-image-content'),
        mimetype: 'image/jpeg',
      } as Express.Multer.File;

      await expect(service.uploadFile(invalidFile)).rejects.toThrow(
        'Nội dung file không đúng định dạng ảnh cho phép (JPEG, PNG, WebP)',
      );
    });
  });
});
