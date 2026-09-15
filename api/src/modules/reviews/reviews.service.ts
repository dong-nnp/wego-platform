import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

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
          photos: { orderBy: { isPrimary: 'desc' } },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      data: reviews.map((r) => ({
        id: r.id,
        rating: Number(r.rating),
        comment: r.comment,
        userId: r.userId,
        createdAt: r.createdAt,
        photos: r.photos.map((p) => ({ id: p.id, url: p.url, isPrimary: p.isPrimary })),
      })),
    };
  }

  async createReview(googlePlaceId: string, dto: CreateReviewDto) {
    const place = await this.findPlaceOrThrow(googlePlaceId);

    // Check đã review chưa
    const existing = await this.prisma.placeReview.findFirst({
      where: { userId: dto.userId, placeCacheId: place.id },
    });
    if (existing) throw new ConflictException('Bạn đã đánh giá địa điểm này rồi');

    // Tạo review + photos trong 1 transaction
    const review = await this.prisma.placeReview.create({
      data: {
        userId: dto.userId,
        placeCacheId: place.id,
        rating: dto.rating,
        comment: dto.comment,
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
        photos: true,
      },
    });

    return {
      id: review.id,
      rating: Number(review.rating),
      comment: review.comment,
      userId: review.userId,
      placeCacheId: review.placeCacheId,
      photos: review.photos.map((p) => ({ id: p.id, url: p.url, isPrimary: p.isPrimary })),
      createdAt: review.createdAt,
    };
  }

  async deleteReview(reviewId: number, userId: number) {
    const review = await this.prisma.placeReview.findUnique({
      where: { id: reviewId },
    });
    if (!review) throw new NotFoundException('Review không tồn tại');
    if (review.userId !== userId) throw new ConflictException('Bạn không có quyền xóa review này');

    await this.prisma.placeReview.update({
      where: { id: reviewId },
      data: { status: 'DELETED' },
    });
  }

  private async findPlaceOrThrow(googlePlaceId: string) {
    const place = await this.prisma.placeCache.findUnique({
      where: { googlePlaceId },
    });
    if (!place) throw new NotFoundException('Địa điểm không tồn tại');
    return place;
  }
}
