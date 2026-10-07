import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ReviewsService } from './reviews.service';

describe('ReviewsService', () => {
  let service: ReviewsService;
  let prisma: {
    placeCache: { findUnique: jest.Mock };
    placeReview: {
      count: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    placeReviewPhoto: {
      findMany: jest.Mock;
      deleteMany: jest.Mock;
    };
    uploadAsset: {
      findMany: jest.Mock;
      updateMany: jest.Mock;
    };
  };

  const mockPlace = { id: 10, googlePlaceId: 'ChIJmock123' };

  beforeEach(() => {
    prisma = {
      placeCache: { findUnique: jest.fn() },
      placeReview: {
        count: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      placeReviewPhoto: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      uploadAsset: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    service = new ReviewsService(prisma as unknown as PrismaService);
  });

  describe('getReviews', () => {
    it('throws NotFoundException when place does not exist', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(null);

      await expect(service.getReviews('invalid-id', 1, 10)).rejects.toThrow(NotFoundException);
    });

    it('returns paginated reviews list with user and photos', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.count.mockResolvedValue(1);
      prisma.placeReview.findMany.mockResolvedValue([
        {
          id: 1,
          rating: 4.5,
          comment: 'Rất tuyệt vời!',
          userId: 2,
          placeCacheId: 10,
          createdAt: new Date('2026-03-01T00:00:00.000Z'),
          updatedAt: new Date('2026-03-01T00:00:00.000Z'),
          user: { id: 2, fullName: 'Nguyen Van A', avatarUrl: 'https://avatar.png' },
          photos: [{ id: 101, url: 'https://photo1.png', isPrimary: true }],
        },
      ]);

      const result = await service.getReviews('ChIJmock123', 1, 10);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].user?.fullName).toBe('Nguyen Van A');
      expect(result.data[0].rating).toBe(4.5);
    });
  });

  describe('getUserReviewForPlace', () => {
    it('returns null when user has not reviewed the place', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findFirst.mockResolvedValue(null);

      const result = await service.getUserReviewForPlace('ChIJmock123', 2);
      expect(result).toBeNull();
    });

    it('returns user review when found', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findFirst.mockResolvedValue({
        id: 1,
        rating: 5,
        comment: 'Tuyệt vời',
        userId: 2,
        placeCacheId: 10,
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
        updatedAt: new Date('2026-03-01T00:00:00.000Z'),
        user: { id: 2, fullName: 'Nguyen Van A', avatarUrl: null },
        photos: [],
      });

      const result = await service.getUserReviewForPlace('ChIJmock123', 2);
      expect(result).not.toBeNull();
      expect(result?.rating).toBe(5);
    });
  });

  describe('createReview', () => {
    it('throws ConflictException when active review already exists', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findUnique.mockResolvedValue({
        id: 1,
        status: 'ACTIVE',
      });

      await expect(
        service.createReview('ChIJmock123', 2, { rating: 5, comment: 'test' }),
      ).rejects.toThrow(ConflictException);
    });

    it('creates new review successfully', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findUnique.mockResolvedValue(null);
      prisma.placeReview.create.mockResolvedValue({
        id: 1,
        rating: 5,
        comment: 'Mới tạo',
        userId: 2,
        placeCacheId: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
        user: { id: 2, fullName: 'Nguyen Van A', avatarUrl: null },
        photos: [],
      });

      const result = await service.createReview('ChIJmock123', 2, {
        rating: 5,
        comment: 'Mới tạo',
      });
      expect(result.id).toBe(1);
      expect(result.rating).toBe(5);
    });

    it('reactivates previously deleted review', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findUnique.mockResolvedValue({
        id: 1,
        status: 'DELETED',
      });
      prisma.placeReviewPhoto.findMany.mockResolvedValue([]);
      prisma.placeReviewPhoto.deleteMany.mockResolvedValue({ count: 0 });
      prisma.placeReview.update.mockResolvedValue({
        id: 1,
        rating: 4,
        comment: 'Đã viết lại',
        userId: 2,
        placeCacheId: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
        user: { id: 2, fullName: 'Nguyen Van A', avatarUrl: null },
        photos: [],
      });

      const result = await service.createReview('ChIJmock123', 2, {
        rating: 4,
        comment: 'Đã viết lại',
      });
      expect(prisma.placeReviewPhoto.deleteMany).toHaveBeenCalledWith({ where: { reviewId: 1 } });
      expect(result.rating).toBe(4);
    });
  });

  describe('updateReview', () => {
    it('throws NotFoundException when review does not exist', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findUnique.mockResolvedValue(null);

      await expect(service.updateReview('ChIJmock123', 2, { rating: 3 })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('updates existing review', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findUnique.mockResolvedValue({
        id: 1,
        status: 'ACTIVE',
      });
      prisma.placeReview.update.mockResolvedValue({
        id: 1,
        rating: 3,
        comment: 'Cập nhật',
        userId: 2,
        placeCacheId: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
        user: { id: 2, fullName: 'Nguyen Van A', avatarUrl: null },
        photos: [],
      });

      const result = await service.updateReview('ChIJmock123', 2, {
        rating: 3,
        comment: 'Cập nhật',
      });
      expect(result.rating).toBe(3);
    });
  });

  describe('deleteReview', () => {
    it('throws NotFoundException when review does not exist', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findUnique.mockResolvedValue(null);

      await expect(service.deleteReview('ChIJmock123', 2)).rejects.toThrow(NotFoundException);
    });

    it('sets status to DELETED', async () => {
      prisma.placeCache.findUnique.mockResolvedValue(mockPlace);
      prisma.placeReview.findUnique.mockResolvedValue({
        id: 1,
        status: 'ACTIVE',
        photos: [],
      });
      prisma.placeReview.update.mockResolvedValue({ id: 1, status: 'DELETED' });

      const result = await service.deleteReview('ChIJmock123', 2);
      expect(prisma.placeReview.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { status: 'DELETED' },
      });
      expect(result.message).toBeDefined();
    });
  });
});
