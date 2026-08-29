import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { BusinessStatus, PhotoSource, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GooglePlacesService, GooglePlace } from './google-places.service';

@Injectable()
export class PlacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly googlePlaces: GooglePlacesService,
  ) {}

  // ─── SEARCH ─────────────────────────────────────────────────────────────────

  async search(q: string, limit = 10) {
    // 1. Check cache DB trước
    const cached = await this.prisma.placeCache.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { formattedAddress: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: limit,
      include: {
        photos: {
          where: { isPrimary: true },
          take: 1,
        },
      },
    });

    if (cached.length >= limit) {
      return this.formatSearchResults(cached);
    }

    // 2. Cache miss → gọi Google Places API
    let googleResults: GooglePlace[] = [];
    try {
      googleResults = await this.googlePlaces.searchText(q, limit);
    } catch {
      // Google API lỗi → trả cache có sẵn (dù ít)
      return this.formatSearchResults(cached);
    }

    if (googleResults.length === 0) {
      return this.formatSearchResults(cached);
    }

    // 3. Upsert vào PlaceCache
    await Promise.all(
      googleResults.map((place) =>
        this.prisma.placeCache.upsert({
          where: { googlePlaceId: place.id },
          create: this.mapGoogleToCache(place),
          update: this.mapGoogleToCacheUpdate(place),
        }),
      ),
    );

    // 4. Lấy lại từ DB (có photos đính kèm)
    const fresh = await this.prisma.placeCache.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { formattedAddress: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: limit,
      include: {
        photos: { where: { isPrimary: true }, take: 1 },
      },
    });

    return this.formatSearchResults(fresh);
  }

  // ─── GET DETAIL ─────────────────────────────────────────────────────────────

  async getByGooglePlaceId(googlePlaceId: string) {
    const place = await this.prisma.placeCache.findUnique({
      where: { googlePlaceId },
      include: {
        photos: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }] },
        reviews: {
          where: { status: 'ACTIVE' },
          select: { rating: true },
        },
      },
    });

    if (!place) throw new NotFoundException('Địa điểm không tồn tại');

    // Tính rating từ user reviews
    const ratings = place.reviews.map((r: { rating: Prisma.Decimal }) => Number(r.rating));
    const userRating =
      ratings.length > 0
        ? Math.round((ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length) * 10) / 10
        : null;

    // Rating distribution
    const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    ratings.forEach((r: number) => {
      const key = Math.round(r);
      if (key >= 1 && key <= 5) distribution[key]++;
    });

    return {
      id: place.id,
      googlePlaceId: place.googlePlaceId,
      name: place.name,
      formattedAddress: place.formattedAddress,
      location: {
        lat: place.latitude ? Number(place.latitude) : null,
        lng: place.longitude ? Number(place.longitude) : null,
      },
      googleRating: place.googleRating ? Number(place.googleRating) : null,
      googleReviewCount: place.googleReviewCount,
      userRating,
      userReviewCount: ratings.length,
      priceLevel: place.priceLevel,
      website: place.website,
      phoneNumber: place.phoneNumber,
      openingHours: place.openingHours,
      businessStatus: place.businessStatus,
      googleMapsUri: place.googleMapsUri,
      types: place.types ? place.types.split(',').map((t: string) => t.trim()) : [],
      photos: place.photos.map((p) => ({
        id: p.id,
        url: p.url,
        source: p.source,
        isPrimary: p.isPrimary,
        isIllustrative: p.isIllustrative,
        width: p.width,
        height: p.height,
      })),
      reviewSummary: {
        average: userRating,
        count: ratings.length,
        distribution,
      },
    };
  }

  // ─── PHOTOS ─────────────────────────────────────────────────────────────────

  async getPhotos(googlePlaceId: string) {
    const place = await this.findCacheOrThrow(googlePlaceId);
    const photos = await this.prisma.placePhoto.findMany({
      where: { placeCacheId: place.id },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    });

    return { total: photos.length, data: photos };
  }

  async addPhoto(googlePlaceId: string, userId: number, photoUrl: string) {
    const place = await this.findCacheOrThrow(googlePlaceId);

    const hasExisting = await this.prisma.placePhoto.count({
      where: { placeCacheId: place.id },
    });

    const photo = await this.prisma.placePhoto.create({
      data: {
        placeCacheId: place.id,
        url: photoUrl,
        source: PhotoSource.USER_UPLOAD,
        isPrimary: hasExisting === 0,
        uploadedById: userId,
      },
    });

    return photo;
  }

  async deletePhoto(googlePlaceId: string, photoId: number, userId: number) {
    const place = await this.findCacheOrThrow(googlePlaceId);

    const photo = await this.prisma.placePhoto.findFirst({
      where: { id: photoId, placeCacheId: place.id },
    });

    if (!photo) throw new NotFoundException('Ảnh không tồn tại');
    if (photo.uploadedById !== userId) {
      throw new ConflictException('Bạn không có quyền xóa ảnh này');
    }

    await this.prisma.placePhoto.delete({ where: { id: photoId } });

    // Nếu ảnh bị xóa là primary → promote ảnh tiếp theo
    if (photo.isPrimary) {
      const next = await this.prisma.placePhoto.findFirst({
        where: { placeCacheId: place.id },
        orderBy: { createdAt: 'asc' },
      });
      if (next) {
        await this.prisma.placePhoto.update({
          where: { id: next.id },
          data: { isPrimary: true },
        });
      }
    }
  }

  // ─── SEED ────────────────────────────────────────────────────────────────────

  async seedPlaces(items: SeedPlaceItem[]) {
    let inserted = 0;
    let photos = 0;
    let skipped = 0;

    for (const item of items) {
      try {
        const place = await this.prisma.placeCache.upsert({
          where: { googlePlaceId: item.googlePlaceId },
          create: {
            googlePlaceId: item.googlePlaceId,
            name: item.name,
            formattedAddress: item.formattedAddress,
            latitude: item.location?.lat,
            longitude: item.location?.lng,
            googleRating: item.rating,
            types: item.types?.join(',') ?? null,
          },
          update: {
            name: item.name,
            formattedAddress: item.formattedAddress,
          },
        });

        for (let i = 0; i < item.photos.length; i++) {
          const p = item.photos[i];
          try {
            await this.prisma.placePhoto.create({
              data: {
                placeCacheId: place.id,
                url: p.url,
                source: p.source as PhotoSource,
                isPrimary: i === 0,
                isIllustrative: p.isIllustrative ?? false,
                width: p.width,
                height: p.height,
              },
            });
            photos++;
          } catch {
            // Ignore duplicate
          }
        }

        inserted++;
      } catch {
        skipped++;
      }
    }

    return { inserted, photos, skipped };
  }

  // ─── PRIVATE HELPERS ─────────────────────────────────────────────────────────

  private async findCacheOrThrow(googlePlaceId: string) {
    const place = await this.prisma.placeCache.findUnique({
      where: { googlePlaceId },
    });
    if (!place) throw new NotFoundException('Địa điểm không tồn tại');
    return place;
  }

  private mapPriceLevel(priceLevel?: string): number | null {
    if (!priceLevel) return null;
    const map: Record<string, number> = {
      PRICE_LEVEL_FREE: 0,
      PRICE_LEVEL_INEXPENSIVE: 1,
      PRICE_LEVEL_MODERATE: 2,
      PRICE_LEVEL_EXPENSIVE: 3,
      PRICE_LEVEL_VERY_EXPENSIVE: 4,
    };
    return map[priceLevel] ?? null;
  }

  private mapBusinessStatus(status?: string): BusinessStatus | null {
    if (!status) return null;
    const map: Record<string, BusinessStatus> = {
      OPERATIONAL: BusinessStatus.OPERATIONAL,
      CLOSED_TEMPORARILY: BusinessStatus.CLOSED_TEMPORARILY,
      CLOSED_PERMANENTLY: BusinessStatus.CLOSED_PERMANENTLY,
    };
    return map[status] ?? null;
  }

  private mapGoogleToCache(place: GooglePlace): Prisma.PlaceCacheCreateInput {
    return {
      googlePlaceId: place.id,
      name: place.displayName?.text ?? '',
      formattedAddress: place.formattedAddress ?? '',
      latitude: place.location?.latitude,
      longitude: place.location?.longitude,
      googleRating: place.rating,
      googleReviewCount: place.userRatingCount,
      priceLevel: this.mapPriceLevel(place.priceLevel),
      website: place.websiteUri,
      phoneNumber: place.nationalPhoneNumber,
      googleMapsUri: place.googleMapsUri,
      businessStatus: this.mapBusinessStatus(place.businessStatus),
      types: place.types?.join(',') ?? null,
      openingHours: place.regularOpeningHours?.weekdayDescriptions?.join('\n') ?? null,
    };
  }

  private mapGoogleToCacheUpdate(place: GooglePlace): Prisma.PlaceCacheUpdateInput {
    return {
      name: place.displayName?.text ?? '',
      formattedAddress: place.formattedAddress ?? '',
      latitude: place.location?.latitude,
      longitude: place.location?.longitude,
      googleRating: place.rating,
      googleReviewCount: place.userRatingCount,
      priceLevel: this.mapPriceLevel(place.priceLevel),
      website: place.websiteUri,
      phoneNumber: place.nationalPhoneNumber,
      googleMapsUri: place.googleMapsUri,
      businessStatus: this.mapBusinessStatus(place.businessStatus),
      types: place.types?.join(',') ?? null,
      openingHours: place.regularOpeningHours?.weekdayDescriptions?.join('\n') ?? null,
      lastUpdated: new Date(),
    };
  }

  private formatSearchResults(places: any[]) {
    return {
      success: true,
      total: places.length,
      data: places.map((p: any) => ({
        id: p.id,
        googlePlaceId: p.googlePlaceId,
        name: p.name,
        formattedAddress: p.formattedAddress,
        location: {
          lat: p.latitude ? Number(p.latitude) : null,
          lng: p.longitude ? Number(p.longitude) : null,
        },
        rating: p.googleRating ? Number(p.googleRating) : null,
        types: p.types ? p.types.split(',').map((t: string) => t.trim()) : [],
        googleMapsUri: p.googleMapsUri,
        businessStatus: p.businessStatus,
        primaryPhoto: p.photos?.[0]
          ? {
              url: p.photos[0].url,
              source: p.photos[0].source,
              isIllustrative: p.photos[0].isIllustrative,
            }
          : null,
      })),
    };
  }
}

export interface SeedPlaceItem {
  googlePlaceId: string;
  name: string;
  formattedAddress: string;
  location: { lat: number; lng: number };
  rating?: number;
  types?: string[];
  businessStatus?: string;
  photos: {
    url: string;
    source: string;
    isIllustrative?: boolean;
    width?: number;
    height?: number;
  }[];
}
