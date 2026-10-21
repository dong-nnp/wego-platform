import { BadRequestException } from '@nestjs/common';
import { Gender, UploadAssetStatus, UploadPurpose, UserStatus } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from './users.service';

const profileRecord = () => ({
  id: 1,
  fullName: 'Test User',
  email: 'user@example.com',
  avatarUrl: null,
  phoneNumber: null,
  dateOfBirth: new Date('2000-01-01T00:00:00.000Z'),
  gender: Gender.OTHER,
  remainingTrips: 3,
  isVerified: true,
  status: UserStatus.ACTIVE,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  _count: { trips: 4, placeReviews: 5, favorites: 6 },
});

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: { findUnique: jest.Mock; update: jest.Mock };
    uploadAsset: { findFirst: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    favorite: { count: jest.Mock; findMany: jest.Mock };
    placeReview: { count: jest.Mock; findMany: jest.Mock };
    trip: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), update: jest.fn() },
      uploadAsset: {
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      favorite: {
        count: jest.fn(),
        findMany: jest.fn(),
      },
      placeReview: {
        count: jest.fn(),
        findMany: jest.fn(),
      },
      trip: {
        findMany: jest.fn(),
      },
      $transaction: jest.fn(async (callback: (tx: typeof prisma) => unknown) => callback(prisma)),
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('returns the documented profile and filtered statistic counts', async () => {
    prisma.user.findUnique.mockResolvedValue(profileRecord());

    await expect(service.getProfile(1)).resolves.toEqual({
      id: 1,
      fullName: 'Test User',
      email: 'user@example.com',
      avatarUrl: null,
      phoneNumber: null,
      dateOfBirth: '2000-01-01',
      gender: Gender.OTHER,
      remainingTrips: 3,
      isVerified: true,
      status: UserStatus.ACTIVE,
      interests: [],
      travelStyles: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      stats: { tripsCount: 4, reviewsCount: 5, favoritesCount: 6 },
    });
  });

  it('rejects an empty update', async () => {
    await expect(service.updateProfile(1, {})).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a future date of birth', async () => {
    await expect(service.updateProfile(1, { dateOfBirth: '2999-01-01' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('only attaches an owned avatar upload and orphans the old one atomically', async () => {
    const newUrl = 'https://res.cloudinary.com/test/new.jpg';
    const oldUrl = 'https://res.cloudinary.com/test/old.jpg';
    prisma.user.findUnique.mockResolvedValue({ avatarUrl: oldUrl });
    prisma.uploadAsset.findFirst.mockResolvedValue({ id: 22 });
    prisma.user.update.mockResolvedValue({ ...profileRecord(), avatarUrl: newUrl });

    await service.updateProfile(1, { avatarUrl: newUrl });

    expect(prisma.uploadAsset.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 1,
        secureUrl: newUrl,
        purpose: UploadPurpose.AVATAR,
        status: { in: [UploadAssetStatus.TEMPORARY, UploadAssetStatus.ATTACHED] },
      },
      select: { id: true },
    });
    expect(prisma.uploadAsset.updateMany).toHaveBeenCalledWith({
      where: { userId: 1, secureUrl: oldUrl, status: UploadAssetStatus.ATTACHED },
      data: { status: UploadAssetStatus.ORPHANED, attachedAt: null },
    });
  });

  it('rejects an avatar URL not owned by the current user', async () => {
    prisma.user.findUnique.mockResolvedValue({ avatarUrl: null });
    prisma.uploadAsset.findFirst.mockResolvedValue(null);

    await expect(
      service.updateProfile(1, { avatarUrl: 'https://res.cloudinary.com/other/image.jpg' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('allows keeping existing avatarUrl without throwing error', async () => {
    const existingUrl = 'https://lh3.googleusercontent.com/oauth/photo.jpg';
    prisma.user.findUnique.mockResolvedValue({ avatarUrl: existingUrl });
    prisma.user.update.mockResolvedValue({ ...profileRecord(), avatarUrl: existingUrl, fullName: 'New Name' });

    const result = await service.updateProfile(1, { fullName: 'New Name', avatarUrl: existingUrl });
    expect(result.fullName).toBe('New Name');
    expect(prisma.uploadAsset.findFirst).not.toHaveBeenCalled();
  });

  it('allows setting external preset avatar URL', async () => {
    const presetUrl = 'https://api.dicebear.com/7.x/adventurer/png?seed=Felix';
    prisma.user.findUnique.mockResolvedValue({ avatarUrl: null });
    prisma.user.update.mockResolvedValue({ ...profileRecord(), avatarUrl: presetUrl });

    const result = await service.updateProfile(1, { avatarUrl: presetUrl });
    expect(result.avatarUrl).toBe(presetUrl);
    expect(prisma.uploadAsset.findFirst).not.toHaveBeenCalled();
  });

  it('returns paginated favorite places list', async () => {
    prisma.favorite.count.mockResolvedValue(1);
    prisma.favorite.findMany.mockResolvedValue([
      {
        id: 10,
        placeCacheId: 100,
        createdAt: new Date('2026-09-01'),
        placeCache: {
          id: 100,
          googlePlaceId: 'ChIJ123',
          name: 'Quán Cafe Đẹp',
          formattedAddress: '123 Đường ABC, Hà Nội',
          googleRating: '4.8',
          googleReviewCount: 150,
          photos: [{ url: 'https://res.cloudinary.com/cafe.jpg' }],
        },
      },
    ]);

    const result = await service.getMyFavorites(1, 1, 10);
    expect(result.meta.total).toBe(1);
    expect(result.data).toHaveLength(1);
    expect(result.data[0].place.name).toBe('Quán Cafe Đẹp');
    expect(result.data[0].place.rating).toBe(4.8);
    expect(result.data[0].place.coverPhoto).toBe('https://res.cloudinary.com/cafe.jpg');
  });

  it('returns paginated my reviews list', async () => {
    prisma.placeReview.count.mockResolvedValue(1);
    prisma.placeReview.findMany.mockResolvedValue([
      {
        id: 20,
        rating: 5.0,
        comment: 'Tuyệt vời',
        createdAt: new Date('2026-09-01'),
        updatedAt: new Date('2026-09-01'),
        placeCache: {
          id: 100,
          googlePlaceId: 'ChIJ123',
          name: 'Quán Cafe Đẹp',
          formattedAddress: '123 Đường ABC, Hà Nội',
          googleRating: '4.8',
          photos: [{ url: 'https://res.cloudinary.com/cafe.jpg' }],
        },
        photos: [{ id: 1, url: 'https://res.cloudinary.com/review1.jpg', isPrimary: true }],
      },
    ]);

    const result = await service.getMyReviews(1, 1, 10);
    expect(result.meta.total).toBe(1);
    expect(result.data).toHaveLength(1);
    expect(result.data[0].comment).toBe('Tuyệt vời');
    expect(result.data[0].rating).toBe(5);
    expect(result.data[0].place.name).toBe('Quán Cafe Đẹp');
    expect(result.data[0].photos[0].url).toBe('https://res.cloudinary.com/review1.jpg');
  });

  it('cleans postal codes (e.g. 100000) and administrative prefixes from top destination', async () => {
    prisma.trip.findMany.mockResolvedValue([
      {
        id: 1,
        title: 'Chuyến đi Hà Nội 100000',
        places: [
          {
            placeCache: {
              name: 'La Poste Cafe',
              formattedAddress: '123 Phố Huế, Hàng Bài, Hoàn Kiếm, Hà Nội 100000, Việt Nam',
              photos: [{ url: 'https://res.cloudinary.com/laposte.jpg' }],
            },
          },
        ],
      },
    ]);

    const result = await service.getTopDestination(1);
    expect(result.destination).toBe('Hà Nội');
    expect(result.completedTripsCount).toBe(1);
    expect(result.coverPhoto).toBe('https://res.cloudinary.com/laposte.jpg');
  });
});
