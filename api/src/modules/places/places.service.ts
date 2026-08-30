import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { BusinessStatus, CacheStatus, PhotoSource, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GooglePlacesService, GooglePlace } from './google-places.service';
import { WikipediaImageService } from './wikipedia-image.service';

/** Cache hợp lệ trong 30 ngày kể từ lần cuối đồng bộ với Google. */
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class PlacesService {
  private readonly logger = new Logger(PlacesService.name);

  /**
   * In-memory set ngăn nhiều request cùng lúc trigger refresh cho cùng
   * một googlePlaceId (thundering herd). Entry tự xóa sau khi refresh
   * hoàn tất (thành công hoặc thất bại).
   */
  private readonly refreshingPlaces = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly googlePlaces: GooglePlacesService,
    private readonly wikipediaImage: WikipediaImageService,
  ) {}

  // ─── SEARCH ─────────────────────────────────────────────────────────────────

  async search(q: string, limit = 10) {
    const staleThreshold = new Date(Date.now() - CACHE_TTL_MS);

    // 1. Check cache DB — chỉ lấy record hợp lệ, chưa hết hạn, chưa đóng cửa
    const cached = await this.prisma.placeCache.findMany({
      where: {
        AND: [
          {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { formattedAddress: { contains: q, mode: 'insensitive' } },
            ],
          },
          {
            OR: [
              { lastUpdated: { gte: staleThreshold } },
              { lastUpdated: null }, // seed data hoặc record cũ chưa có lastUpdated
            ],
          },
        ],
        cacheStatus: CacheStatus.VALID,
        businessStatus: { not: BusinessStatus.CLOSED_PERMANENTLY },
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

    // 3.5. Thử lấy ảnh Wikipedia cho place chưa có ảnh (chạy song song)
    await Promise.all(
      googleResults.map(async (gPlace) => {
        const dbPlace = await this.prisma.placeCache.findUnique({
          where: { googlePlaceId: gPlace.id },
          select: { id: true, name: true },
        });
        if (dbPlace) {
          await this.tryFetchWikipediaPhoto(dbPlace.id, dbPlace.name);
        }
      }),
    );

    // 4. Lấy lại từ DB theo googlePlaceId (đảm bảo lấy đúng kết quả Google trả về)
    const googleIds = googleResults.map((p) => p.id);
    const fresh = await this.prisma.placeCache.findMany({
      where: { googlePlaceId: { in: googleIds } },
      take: limit,
      include: {
        photos: { where: { isPrimary: true }, take: 1 },
      },
    });

    return this.formatSearchResults(fresh);
  }

  // ─── GET DETAIL ─────────────────────────────────────────────────────────────

  async getByGooglePlaceId(googlePlaceId: string) {
    const includeClause = {
      photos: { orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'desc' as const }] },
      reviews: {
        where: { status: 'ACTIVE' as const },
        select: { rating: true as const },
      },
    };

    let place = await this.prisma.placeCache.findUnique({
      where: { googlePlaceId },
      include: includeClause,
    });

    // DB miss → thử fetch từ Google rồi lưu vào cache
    if (!place) {
      const googleData = await this.googlePlaces.getPlaceById(googlePlaceId);
      if (!googleData) {
        throw new NotFoundException('Địa điểm không tồn tại trên Google');
      }

      await this.prisma.placeCache.create({
        data: this.mapGoogleToCache(googleData),
      });

      // Thử lấy ảnh từ Wikipedia cho place mới
      const newPlace = await this.prisma.placeCache.findUnique({
        where: { googlePlaceId },
      });
      if (newPlace) {
        await this.tryFetchWikipediaPhoto(newPlace.id, newPlace.name);
      }

      place = await this.prisma.placeCache.findUnique({
        where: { googlePlaceId },
        include: includeClause,
      });

      if (!place) throw new NotFoundException('Địa điểm không tồn tại');
    }

    // Lazy refresh (stale-while-revalidate): nếu data cũ hơn TTL → refresh
    // ngầm từ Google, trả data hiện có ngay cho client không phải chờ.
    // ⚠️ Fire-and-forget: chỉ an toàn với long-running server (NestJS).
    //    Nếu migrate sang serverless, cần đổi thành await hoặc dùng queue.
    const isStale = place.lastUpdated
      ? Date.now() - place.lastUpdated.getTime() > CACHE_TTL_MS
      : true; // null = chưa từng đồng bộ với Google

    if (isStale && !this.refreshingPlaces.has(googlePlaceId)) {
      this.refreshPlaceFromGoogle(googlePlaceId);
    }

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
            lastUpdated: new Date(),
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
      lastUpdated: new Date(),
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
      cacheStatus: CacheStatus.VALID,
      lastUpdated: new Date(),
    };
  }

  /**
   * Refresh ngầm một địa điểm từ Google Places API.
   * Fire-and-forget — không throw, chỉ log lỗi.
   */
  private async refreshPlaceFromGoogle(googlePlaceId: string): Promise<void> {
    this.refreshingPlaces.add(googlePlaceId);
    try {
      const googleData = await this.googlePlaces.getPlaceById(googlePlaceId);

      if (!googleData) {
        // Google không trả dữ liệu → địa điểm có thể đã bị xóa
        this.logger.warn(
          `Google Places API trả null cho ${googlePlaceId} — đánh dấu CLOSED_PERMANENTLY`,
        );
        await this.prisma.placeCache.update({
          where: { googlePlaceId },
          data: {
            businessStatus: BusinessStatus.CLOSED_PERMANENTLY,
            cacheStatus: CacheStatus.EXPIRED,
            lastUpdated: new Date(),
          },
        });
        return;
      }

      await this.prisma.placeCache.update({
        where: { googlePlaceId },
        data: this.mapGoogleToCacheUpdate(googleData),
      });

      // Nếu place vẫn chưa có ảnh sau refresh → thử Wikipedia
      const photoCount = await this.prisma.placePhoto.count({
        where: { placeCacheId: (await this.prisma.placeCache.findUnique({ where: { googlePlaceId } }))!.id },
      });
      if (photoCount === 0) {
        const place = await this.prisma.placeCache.findUnique({ where: { googlePlaceId } });
        if (place) {
          await this.tryFetchWikipediaPhoto(place.id, place.name);
        }
      }

      this.logger.log(`Đã refresh cache cho ${googlePlaceId}`);
    } catch (error) {
      this.logger.error(
        `Refresh cache thất bại cho ${googlePlaceId}: ${error instanceof Error ? error.message : error}`,
      );
    } finally {
      this.refreshingPlaces.delete(googlePlaceId);
    }
  }

  /**
   * Thử lấy ảnh đại diện từ Vietnamese Wikipedia.
   * Chỉ hoạt động cho landmark/di tích nổi tiếng có trang Wikipedia.
   * Không throw — nếu không tìm thấy thì thôi.
   */
  private async tryFetchWikipediaPhoto(placeCacheId: number, placeName: string): Promise<void> {
    // Đã có ảnh → bỏ qua
    const existingCount = await this.prisma.placePhoto.count({
      where: { placeCacheId },
    });
    if (existingCount > 0) return;

    const wikiImage = await this.wikipediaImage.findImage(placeName);
    if (!wikiImage) return;

    try {
      await this.prisma.placePhoto.create({
        data: {
          placeCacheId,
          url: wikiImage.url,
          source: PhotoSource.SEED_WIKIMEDIA,
          isPrimary: true,
          isIllustrative: true, // ảnh Wikipedia = minh họa, không phải ảnh user chụp
          width: wikiImage.width,
          height: wikiImage.height,
        },
      });
      this.logger.log(`Wikipedia photo saved for place #${placeCacheId} ("${placeName}")`);
    } catch {
      // Duplicate hoặc lỗi DB → bỏ qua
    }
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
