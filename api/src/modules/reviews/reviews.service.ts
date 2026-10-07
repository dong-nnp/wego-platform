import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PhotoSource, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';

type ReviewWithRelations = Prisma.PlaceReviewGetPayload<{
  include: {
    user: { select: { id: true; fullName: true; avatarUrl: true } };
    photos: true;
  };
}>;

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lấy danh sách đánh giá của địa điểm theo trang (chỉ lấy status ACTIVE, sắp xếp mới nhất)
   */
  async getReviews(googlePlaceId: string, page = 1, limit = 10) {
    const place = await this.findPlaceOrThrow(googlePlaceId);

    const [total, reviews] = await Promise.all([
      this.prisma.placeReview.count({
        where: { placeCacheId: place.id, status: 'ACTIVE' },
      }),
      this.prisma.placeReview.findMany({
        where: { placeCacheId: place.id, status: 'ACTIVE' },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
            },
          },
          photos: { orderBy: { isPrimary: 'desc' } },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      data: reviews.map((r) => this.formatReview(r)),
    };
  }

  /**
   * Lấy đánh giá của chính người dùng đối với địa điểm
   */
  async getUserReviewForPlace(googlePlaceId: string, userId: number) {
    const place = await this.findPlaceOrThrow(googlePlaceId);

    const review = await this.prisma.placeReview.findFirst({
      where: {
        userId,
        placeCacheId: place.id,
        status: 'ACTIVE',
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
          },
        },
        photos: { orderBy: { isPrimary: 'desc' } },
      },
    });

    if (!review) {
      return null;
    }

    return this.formatReview(review);
  }

  /**
   * Tạo đánh giá mới (hoặc tái kích hoạt đánh giá đã xóa trước đó)
   */
  async createReview(googlePlaceId: string, userId: number, dto: CreateReviewDto) {
    const place = await this.findPlaceOrThrow(googlePlaceId);

    // Kiểm tra xem người dùng đã từng đánh giá địa điểm này chưa
    const existing = await this.prisma.placeReview.findUnique({
      where: {
        userId_placeCacheId: {
          userId,
          placeCacheId: place.id,
        },
      },
    });

    if (existing) {
      if (existing.status !== 'DELETED') {
        throw new ConflictException('Bạn đã đánh giá địa điểm này rồi');
      }

      // Nếu đã từng xóa, tái kích hoạt và cập nhật nội dung mới
      const oldPhotos = await this.prisma.placeReviewPhoto.findMany({
        where: { reviewId: existing.id },
        select: { url: true },
      });

      await this.prisma.placeReviewPhoto.deleteMany({
        where: { reviewId: existing.id },
      });

      const oldUrls = oldPhotos.map((p) => p.url);
      if (oldUrls.length) await this.orphanAssets(oldUrls);

      if (dto.photoUrls?.length) {
        await this.validatePhotoOwnership(userId, dto.photoUrls);
      }

      const updated = await this.prisma.placeReview.update({
        where: { id: existing.id },
        data: {
          rating: dto.rating,
          comment: dto.comment ?? null,
          spendingRange: dto.spendingRange ?? null,
          status: 'ACTIVE',
          photos: dto.photoUrls?.length
            ? {
                create: dto.photoUrls.map((url, i) => ({
                  url,
                  isPrimary: i === 0,
                })),
              }
            : undefined,
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
            },
          },
          photos: { orderBy: { isPrimary: 'desc' } },
        },
      });

      if (dto.photoUrls?.length) {
        await this.attachAssets(dto.photoUrls);
        await this.syncCommunityPhotosToPlace(place.id, dto.photoUrls, userId);
      }

      return this.formatReview(updated);
    }

    if (dto.photoUrls?.length) {
      await this.validatePhotoOwnership(userId, dto.photoUrls);
    }

    const review = await this.prisma.placeReview.create({
      data: {
        userId,
        placeCacheId: place.id,
        rating: dto.rating,
        comment: dto.comment,
        spendingRange: dto.spendingRange ?? null,
        photos: dto.photoUrls?.length
          ? {
              create: dto.photoUrls.map((url, i) => ({
                url,
                isPrimary: i === 0,
              })),
            }
          : undefined,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
          },
        },
        photos: { orderBy: { isPrimary: 'desc' } },
      },
    });

    if (dto.photoUrls?.length) {
      await this.attachAssets(dto.photoUrls);
      await this.syncCommunityPhotosToPlace(place.id, dto.photoUrls, userId);
    }

    return this.formatReview(review);
  }

  /**
   * Cập nhật đánh giá của chính người dùng
   */
  async updateReview(googlePlaceId: string, userId: number, dto: UpdateReviewDto) {
    const place = await this.findPlaceOrThrow(googlePlaceId);

    const review = await this.prisma.placeReview.findUnique({
      where: {
        userId_placeCacheId: {
          userId,
          placeCacheId: place.id,
        },
      },
    });

    if (!review || review.status === 'DELETED') {
      throw new NotFoundException('Bạn chưa đánh giá địa điểm này');
    }

    // Nếu có truyền danh sách ảnh mới, thay thế toàn bộ ảnh cũ
    if (dto.photoUrls !== undefined) {
      const oldPhotos = await this.prisma.placeReviewPhoto.findMany({
        where: { reviewId: review.id },
        select: { url: true },
      });

      await this.prisma.placeReviewPhoto.deleteMany({
        where: { reviewId: review.id },
      });

      const oldUrls = oldPhotos.map((p) => p.url);
      if (oldUrls.length) await this.orphanAssets(oldUrls);

      if (dto.photoUrls.length) {
        await this.validatePhotoOwnership(userId, dto.photoUrls);
      }
    }

    const updated = await this.prisma.placeReview.update({
      where: { id: review.id },
      data: {
        rating: dto.rating !== undefined ? dto.rating : undefined,
        comment: dto.comment !== undefined ? dto.comment : undefined,
        spendingRange: dto.spendingRange !== undefined ? dto.spendingRange : undefined,
        photos:
          dto.photoUrls !== undefined
            ? {
                create: dto.photoUrls.map((url, i) => ({
                  url,
                  isPrimary: i === 0,
                })),
              }
            : undefined,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
          },
        },
        photos: { orderBy: { isPrimary: 'desc' } },
      },
    });

    if (dto.photoUrls?.length) {
      await this.attachAssets(dto.photoUrls);
    }

    return this.formatReview(updated);
  }

  /**
   * Xóa đánh giá (soft delete: chuyển status sang DELETED)
   */
  async deleteReview(googlePlaceId: string, userId: number) {
    const place = await this.findPlaceOrThrow(googlePlaceId);

    const review = await this.prisma.placeReview.findUnique({
      where: {
        userId_placeCacheId: {
          userId,
          placeCacheId: place.id,
        },
      },
      include: {
        photos: { select: { url: true } },
      },
    });

    if (!review || review.status === 'DELETED') {
      throw new NotFoundException('Bạn chưa đánh giá địa điểm này');
    }

    await this.prisma.placeReview.update({
      where: { id: review.id },
      data: { status: 'DELETED' },
    });

    // Orphan các UploadAsset liên quan
    const photoUrls = review.photos.map((p) => p.url);
    if (photoUrls.length) await this.orphanAssets(photoUrls);

    return { message: 'Đã xóa đánh giá thành công' };
  }

  /**
   * Kiểm tra tất cả photoUrls thuộc về user hiện tại và có trạng thái hợp lệ.
   */
  private async validatePhotoOwnership(userId: number, photoUrls: string[]) {
    const assets = await this.prisma.uploadAsset.findMany({
      where: {
        secureUrl: { in: photoUrls },
        userId,
        purpose: 'REVIEW',
        status: { in: ['TEMPORARY', 'ATTACHED'] },
      },
    });

    const foundUrls = new Set(assets.map((a) => a.secureUrl));
    const invalid = photoUrls.filter((url) => !foundUrls.has(url));
    if (invalid.length > 0) {
      throw new BadRequestException('Một số ảnh không hợp lệ hoặc không thuộc về bạn');
    }
  }

  /**
   * Đánh dấu UploadAsset là ATTACHED khi ảnh được sử dụng trong review.
   */
  private async attachAssets(photoUrls: string[]) {
    await this.prisma.uploadAsset.updateMany({
      where: { secureUrl: { in: photoUrls } },
      data: { status: 'ATTACHED', attachedAt: new Date() },
    });
  }

  /**
   * Đánh dấu UploadAsset là ORPHANED khi ảnh không còn được sử dụng.
   */
  private async orphanAssets(photoUrls: string[]) {
    await this.prisma.uploadAsset.updateMany({
      where: {
        secureUrl: { in: photoUrls },
        status: { in: ['TEMPORARY', 'ATTACHED'] },
      },
      data: { status: 'ORPHANED', attachedAt: null },
    });
  }

  private async findPlaceOrThrow(googlePlaceId: string) {
    const place = await this.prisma.placeCache.findUnique({
      where: { googlePlaceId },
    });
    if (!place) throw new NotFoundException('Địa điểm không tồn tại');
    return place;
  }

  private formatReview(r: ReviewWithRelations) {
    return {
      id: r.id,
      rating: Number(r.rating),
      comment: r.comment,
      spendingRange: r.spendingRange ?? null,
      userId: r.userId,
      user: r.user
        ? {
            id: r.user.id,
            fullName: r.user.fullName,
            avatarUrl: r.user.avatarUrl,
          }
        : undefined,
      placeCacheId: r.placeCacheId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      photos:
        r.photos.map((p) => ({
          id: p.id,
          url: p.url,
          isPrimary: p.isPrimary,
        })) ?? [],
    };
  }

  /**
   * Nguồn 3: Tự động đưa ảnh thật do cộng đồng WEGO upload khi review vào kho ảnh PlacePhoto của địa điểm
   */
  private async syncCommunityPhotosToPlace(
    placeCacheId: number,
    photoUrls: string[],
    userId: number,
  ) {
    if (!photoUrls || photoUrls.length === 0) return;
    for (const url of photoUrls) {
      try {
        const existing = await this.prisma.placePhoto.findFirst({
          where: { placeCacheId, url },
        });
        if (!existing) {
          const count = await this.prisma.placePhoto.count({
            where: { placeCacheId },
          });
          await this.prisma.placePhoto.create({
            data: {
              placeCacheId,
              url,
              source: PhotoSource.USER_UPLOAD,
              isPrimary: count === 0,
              isIllustrative: false,
              uploadedById: userId,
            },
          });
        }
      } catch {
        // bỏ qua nếu có race condition hoặc lỗi trùng
      }
    }
  }
}
