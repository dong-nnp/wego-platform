import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma, ReviewStatus, TripStatus, UploadAssetStatus, UploadPurpose } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { UpdateUserProfileDto } from './dto/update-user-profile.dto';
import { UserProfileResponseDto } from './dto/user-profile-response.dto';

const profileSelect = Prisma.validator<Prisma.UserSelect>()({
  id: true,
  fullName: true,
  email: true,
  avatarUrl: true,
  phoneNumber: true,
  dateOfBirth: true,
  gender: true,
  remainingTrips: true,
  isVerified: true,
  status: true,
  createdAt: true,
  _count: {
    select: {
      trips: { where: { status: { not: TripStatus.CANCELLED } } },
      placeReviews: { where: { status: ReviewStatus.ACTIVE } },
      favorites: true,
    },
  },
});

type ProfileRecord = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: number): Promise<UserProfileResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: profileSelect,
    });
    if (!user) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    return this.toResponse(user);
  }

  async updateProfile(userId: number, dto: UpdateUserProfileDto): Promise<UserProfileResponseDto> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('At least one profile field must be provided');
    }

    if (dto.dateOfBirth && dto.dateOfBirth > new Date().toISOString().slice(0, 10)) {
      throw new BadRequestException('Date of birth must not be in the future');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { id: userId },
        select: { avatarUrl: true },
      });
      if (!current) {
        throw new UnauthorizedException('Invalid or expired session');
      }

      if (typeof dto.avatarUrl === 'string') {
        const ownedAvatar = await tx.uploadAsset.findFirst({
          where: {
            userId,
            secureUrl: dto.avatarUrl,
            purpose: UploadPurpose.AVATAR,
            status: { in: [UploadAssetStatus.TEMPORARY, UploadAssetStatus.ATTACHED] },
          },
          select: { id: true },
        });
        if (!ownedAvatar) {
          throw new BadRequestException('Avatar must come from an authenticated avatar upload');
        }

        await tx.uploadAsset.update({
          where: { id: ownedAvatar.id },
          data: { status: UploadAssetStatus.ATTACHED, attachedAt: new Date() },
        });
      }

      const data: Prisma.UserUpdateInput = {};
      if (dto.fullName !== undefined) data.fullName = dto.fullName;
      if (dto.avatarUrl !== undefined) data.avatarUrl = dto.avatarUrl;
      if (dto.phoneNumber !== undefined) data.phoneNumber = dto.phoneNumber;
      if (dto.gender !== undefined) data.gender = dto.gender;
      if (dto.dateOfBirth !== undefined) {
        data.dateOfBirth = dto.dateOfBirth ? new Date(`${dto.dateOfBirth}T00:00:00.000Z`) : null;
      }

      const user = await tx.user.update({ where: { id: userId }, data, select: profileSelect });

      if (current.avatarUrl && current.avatarUrl !== dto.avatarUrl && dto.avatarUrl !== undefined) {
        await tx.uploadAsset.updateMany({
          where: { userId, secureUrl: current.avatarUrl, status: UploadAssetStatus.ATTACHED },
          data: { status: UploadAssetStatus.ORPHANED, attachedAt: null },
        });
      }

      return user;
    });

    return this.toResponse(updated);
  }

  private toResponse(user: ProfileRecord): UserProfileResponseDto {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      avatarUrl: user.avatarUrl,
      phoneNumber: user.phoneNumber,
      dateOfBirth: user.dateOfBirth?.toISOString().slice(0, 10) ?? null,
      gender: user.gender,
      remainingTrips: user.remainingTrips,
      isVerified: user.isVerified,
      status: user.status,
      createdAt: user.createdAt,
      stats: {
        tripsCount: user._count.trips,
        reviewsCount: user._count.placeReviews,
        favoritesCount: user._count.favorites,
      },
    };
  }

  async getMyFavorites(userId: number, page: number = 1, limit: number = 10) {
    const validPage = page > 0 ? page : 1;
    const validLimit = limit > 0 ? Math.min(limit, 50) : 10;
    const skip = (validPage - 1) * validLimit;

    const [total, favorites] = await Promise.all([
      this.prisma.favorite.count({ where: { userId } }),
      this.prisma.favorite.findMany({
        where: { userId },
        skip,
        take: validLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          placeCache: {
            select: {
              id: true,
              googlePlaceId: true,
              name: true,
              formattedAddress: true,
              googleRating: true,
              googleReviewCount: true,
              photos: {
                take: 1,
                orderBy: { isPrimary: 'desc' },
                select: { url: true },
              },
            },
          },
        },
      }),
    ]);

    return {
      data: favorites.map((f) => ({
        id: f.id,
        placeCacheId: f.placeCacheId,
        createdAt: f.createdAt,
        place: {
          id: f.placeCache.id,
          googlePlaceId: f.placeCache.googlePlaceId,
          name: f.placeCache.name,
          formattedAddress: f.placeCache.formattedAddress,
          rating: f.placeCache.googleRating ? Number(f.placeCache.googleRating) : null,
          reviewCount: f.placeCache.googleReviewCount,
          coverPhoto: f.placeCache.photos?.[0]?.url ?? null,
        },
      })),
      meta: {
        total,
        page: validPage,
        limit: validLimit,
        totalPages: Math.ceil(total / validLimit) || 1,
      },
    };
  }

  async getMyReviews(userId: number, page: number = 1, limit: number = 10) {
    const validPage = page > 0 ? page : 1;
    const validLimit = limit > 0 ? Math.min(limit, 50) : 10;
    const skip = (validPage - 1) * validLimit;

    const [total, reviews] = await Promise.all([
      this.prisma.placeReview.count({
        where: { userId, status: ReviewStatus.ACTIVE },
      }),
      this.prisma.placeReview.findMany({
        where: { userId, status: ReviewStatus.ACTIVE },
        skip,
        take: validLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          placeCache: {
            select: {
              id: true,
              googlePlaceId: true,
              name: true,
              formattedAddress: true,
              googleRating: true,
              googleReviewCount: true,
              photos: {
                take: 1,
                orderBy: { isPrimary: 'desc' },
                select: { url: true },
              },
            },
          },
          photos: {
            orderBy: { isPrimary: 'desc' },
            select: { id: true, url: true, isPrimary: true },
          },
        },
      }),
    ]);

    return {
      data: reviews.map((r) => ({
        id: r.id,
        rating: Number(r.rating),
        comment: r.comment,
        spendingRange: r.spendingRange ?? null,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        place: {
          id: r.placeCache.id,
          googlePlaceId: r.placeCache.googlePlaceId,
          name: r.placeCache.name,
          formattedAddress: r.placeCache.formattedAddress,
          rating: r.placeCache.googleRating ? Number(r.placeCache.googleRating) : null,
          coverPhoto: r.placeCache.photos?.[0]?.url ?? null,
        },
        photos: r.photos.map((p) => ({
          id: p.id,
          url: p.url,
          isPrimary: p.isPrimary,
        })),
      })),
      meta: {
        total,
        page: validPage,
        limit: validLimit,
        totalPages: Math.ceil(total / validLimit) || 1,
      },
    };
  }
}


