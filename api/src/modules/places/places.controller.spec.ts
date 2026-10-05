jest.mock('@nestjs/schedule', () => ({ Cron: jest.fn(() => jest.fn()) }));

import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ClosureReportReason, Role } from '@prisma/client';
import { PlacesController } from './places.controller';
import { PlacesService } from './places.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { ContentModerationService } from '../admin/content-moderation.service';
import { AdminPlacesService } from '../admin/admin-places.service';
import { DiscoveryService } from './discovery.service';
import { ExperienceService } from './experience.service';

describe('PlacesController', () => {
  let controller: PlacesController;
  let placesService: jest.Mocked<PlacesService>;
  let cloudinaryService: jest.Mocked<CloudinaryService>;
  let contentModerationService: jest.Mocked<ContentModerationService>;
  let adminPlacesService: jest.Mocked<AdminPlacesService>;

  const mockUser: AuthenticatedUser = {
    id: 42,
    email: 'traveler@example.com',
    role: Role.USER,
  };

  const mockAdminUser: AuthenticatedUser = {
    id: 1,
    email: 'admin@example.com',
    role: Role.ADMIN,
  };

  beforeEach(async () => {
    const mockPlacesService = {
      search: jest.fn(),
      seedPlaces: jest.fn(),
      cleanupStaleRecords: jest.fn(),
      forceRefresh: jest.fn(),
      reportInaccuracy: jest.fn(),
      getByGooglePlaceId: jest.fn(),
      getPhotos: jest.fn(),
      addPhoto: jest.fn(),
    };

    const mockCloudinaryService = {
      uploadFile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PlacesController],
      providers: [
        { provide: PlacesService, useValue: mockPlacesService },
        { provide: CloudinaryService, useValue: mockCloudinaryService },
        {
          provide: DiscoveryService,
          useValue: { getDiscoveryPlaces: jest.fn(), triggerRefresh: jest.fn() },
        },
        {
          provide: ExperienceService,
          useValue: { getExperiences: jest.fn(), triggerRefresh: jest.fn() },
        },
        {
          provide: ContentModerationService,
          useValue: { deletePlacePhoto: jest.fn() },
        },
        {
          provide: AdminPlacesService,
          useValue: {
            captureRefreshSnapshot: jest.fn(),
            recordForceRefresh: jest.fn(),
            createClosureReport: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<PlacesController>(PlacesController);
    placesService = module.get(PlacesService);
    cloudinaryService = module.get(CloudinaryService);
    contentModerationService = module.get(ContentModerationService);
    adminPlacesService = module.get(AdminPlacesService);
  });

  describe('uploadPhoto', () => {
    it('throws BadRequestException if no file is provided', async () => {
      await expect(controller.uploadPhoto('place123', mockUser, null as any)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('uploads to cloudinary and calls placesService.addPhoto with authenticated user id', async () => {
      const mockFile = {
        buffer: Buffer.from('mock-image'),
        mimetype: 'image/jpeg',
      } as Express.Multer.File;

      cloudinaryService.uploadFile.mockResolvedValue('https://res.cloudinary.com/test.jpg');
      placesService.addPhoto.mockResolvedValue({ id: 10 } as any);

      const result = await controller.uploadPhoto('place123', mockUser, mockFile);

      expect(cloudinaryService.uploadFile).toHaveBeenCalledWith(mockFile);
      expect(placesService.addPhoto).toHaveBeenCalledWith(
        'place123',
        mockUser.id,
        'https://res.cloudinary.com/test.jpg',
      );
      expect(result).toEqual({ id: 10 });
    });
  });

  describe('deletePhoto', () => {
    it('delegates deletion to moderation with the authenticated user', async () => {
      contentModerationService.deletePlacePhoto.mockResolvedValue(undefined);

      await controller.deletePhoto('place123', 99, mockUser, { reason: 'Duplicate photo' });

      expect(contentModerationService.deletePlacePhoto).toHaveBeenCalledWith(
        mockUser,
        'place123',
        99,
        { reason: 'Duplicate photo' },
      );
    });
  });

  describe('admin endpoints', () => {
    it('seed delegates to placesService.seedPlaces', async () => {
      placesService.seedPlaces.mockResolvedValue({ imported: 5 } as any);

      const result = await controller.seed([]);
      expect(placesService.seedPlaces).toHaveBeenCalledWith([]);
      expect(result).toEqual({ imported: 5 });
    });

    it('cleanup delegates to placesService.cleanupStaleRecords with dryRun option', async () => {
      placesService.cleanupStaleRecords.mockResolvedValue({ deleted: 0 } as any);

      await controller.cleanup('true');
      expect(placesService.cleanupStaleRecords).toHaveBeenCalledWith(true);

      await controller.cleanup('false');
      expect(placesService.cleanupStaleRecords).toHaveBeenCalledWith(false);
    });

    it('forceRefresh delegates and records an admin audit', async () => {
      const snapshot = {
        id: 1,
        googlePlaceId: 'place123',
        businessStatus: null,
        cacheStatus: 'VALID' as const,
        lastUpdated: null,
      };
      adminPlacesService.captureRefreshSnapshot.mockResolvedValue(snapshot);
      placesService.forceRefresh.mockResolvedValue({ id: 1 } as any);
      adminPlacesService.recordForceRefresh.mockResolvedValue(undefined);

      const result = await controller.forceRefresh('place123', mockAdminUser, {
        reason: 'Manual verification',
      });
      expect(placesService.forceRefresh).toHaveBeenCalledWith('place123');
      expect(adminPlacesService.recordForceRefresh).toHaveBeenCalledWith(
        mockAdminUser,
        'Manual verification',
        snapshot,
      );
      expect(result).toEqual({ id: 1 });
    });
  });

  describe('createClosureReport', () => {
    it('delegates closure reports with the authenticated user id', async () => {
      const dto = { reason: ClosureReportReason.CLOSED_TEMPORARILY, comment: 'Gate is locked' };
      adminPlacesService.createClosureReport.mockResolvedValue({ id: 7 } as never);

      await controller.createClosureReport('place123', mockUser, dto);

      expect(adminPlacesService.createClosureReport).toHaveBeenCalledWith(
        mockUser.id,
        'place123',
        dto,
      );
    });
  });

  describe('search', () => {
    it('delegates to placesService.search with dto', async () => {
      const mockResult = { success: true, total: 1, data: [] };
      placesService.search.mockResolvedValue(mockResult as any);

      const dto = { q: 'cafe', limit: 5, category: 'cafe', minRating: 4.0 };
      const result = await controller.search(dto as any);
      expect(placesService.search).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockResult);
    });
  });

  describe('reportInaccuracy', () => {
    it('delegates to placesService.reportInaccuracy', async () => {
      placesService.reportInaccuracy.mockResolvedValue({ status: 'marked_for_refresh' } as any);

      const result = await controller.reportInaccuracy('place123');
      expect(placesService.reportInaccuracy).toHaveBeenCalledWith('place123');
      expect(result).toEqual({ status: 'marked_for_refresh' });
    });
  });
});
