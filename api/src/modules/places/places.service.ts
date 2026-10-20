import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { BusinessStatus, CacheStatus, PhotoSource, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GooglePlacesService, GooglePlace } from './google-places.service';
import { WikipediaImageService } from './wikipedia-image.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { stripDiacritics } from './utils/text.util';
import { SearchPlacesDto } from './dto/places.dto';

/** Tính khoảng cách theo công thức Haversine giữa 2 tọa độ (đơn vị: mét) */
function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371e3; // bán kính Trái Đất theo mét
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/** Cache hợp lệ trong 30 ngày kể từ lần cuối đồng bộ với Google. */
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

type SearchPlaceRecord = Prisma.PlaceCacheGetPayload<{
  include: { photos: true };
}>;

export interface PlaceSearchResponse {
  success: true;
  total: number;
  data: Array<{
    id: number;
    googlePlaceId: string;
    name: string;
    formattedAddress: string | null;
    latitude: Prisma.Decimal | null;
    longitude: Prisma.Decimal | null;
    location: { lat: number | null; lng: number | null };
    distance: number | null;
    rating: number | null;
    types: string[];
    googleMapsUri: string | null;
    businessStatus: BusinessStatus | null;
    photos: Array<{
      url: string;
      photoUrl: string;
      source: PhotoSource;
      isIllustrative: boolean;
    }>;
    primaryPhoto: {
      url: string;
      source: PhotoSource;
      isIllustrative: boolean;
    } | null;
  }>;
}

@Injectable()
export class PlacesService {
  private readonly logger = new Logger(PlacesService.name);

  /** Timeout cho Google API call khi cache-miss (10 giây). */
  private static readonly FETCH_TIMEOUT_MS = 10_000;

  /**
   * In-memory set ngăn nhiều request cùng lúc trigger refresh cho cùng
   * một googlePlaceId (thundering herd stale). Entry tự xóa sau khi refresh
   * hoàn tất (thành công hoặc thất bại).
   */
  private readonly refreshingPlaces = new Set<string>();

  /**
   * Promise cache ngăn thundering herd ở cache-miss (Detail).
   * Nhiều request cùng 1 place mới → chỉ gọi Google 1 lần, các request
   * còn lại chờ chung promise.
   */
  private readonly fetchPromises = new Map<string, Promise<unknown>>();

  /**
   * In-memory set ngăn nhiều search cùng query trigger background refresh
   * trùng lặp. Key đã normalize (trim + lowercase).
   */
  private readonly refreshingQueries = new Set<string>();

  /**
   * Promise cache ngăn thundering herd cho search cache-miss.
   */
  private readonly searchPromises = new Map<string, Promise<PlaceSearchResponse>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly googlePlaces: GooglePlacesService,
    private readonly wikipediaImage: WikipediaImageService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  // ─── SEARCH ─────────────────────────────────────────────────────────────────

  async search(queryOrDto: string | SearchPlacesDto, limitParam = 10) {
    const dto: SearchPlacesDto =
      typeof queryOrDto === 'string' ? { q: queryOrDto, limit: limitParam } : queryOrDto;

    const { q, limit = 10, category, minRating, radius, lat, lng, tags, sort = 'relevant' } = dto;

    // Cap limit to 20 max to match Google Places API limit and DTO validation
    const maxLimit = Math.min(Math.max(limit, 1), 20);

    const userCoords =
      lat !== undefined && lng !== undefined && !isNaN(Number(lat)) && !isNaN(Number(lng))
        ? { lat: Number(lat), lng: Number(lng) }
        : undefined;

    // 1. Build Prisma where condition
    const where: Prisma.PlaceCacheWhereInput = {
      cacheStatus: CacheStatus.VALID,
      businessStatus: { not: BusinessStatus.CLOSED_PERMANENTLY },
    };

    if (q && q.trim()) {
      where.searchText = { contains: stripDiacritics(q.trim()) };
    }

    if (minRating !== undefined && minRating !== null && !isNaN(Number(minRating))) {
      where.googleRating = { gte: Number(minRating) };
    }

    if (category) {
      const catList = category
        .split(',')
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean);
      if (catList.length === 1) {
        where.types = { contains: catList[0] };
      } else if (catList.length > 1) {
        where.OR = catList.map((cat) => ({
          types: { contains: cat },
        }));
      }
    }

    if (tags) {
      const tagList = tags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      if (tagList.length > 0) {
        where.placeTags = {
          some: {
            tag: {
              name: { in: tagList },
            },
          },
        };
      }
    }

    const orderBy: Prisma.PlaceCacheOrderByWithRelationInput | undefined =
      sort === 'high_rating' || !q ? { googleRating: 'desc' } : undefined;

    // Lấy dư nếu cần filter khoảng cách trên bộ nhớ
    const dbTake = radius && userCoords ? Math.max(maxLimit * 10, 200) : maxLimit;

    const cached = await this.prisma.placeCache.findMany({
      where,
      take: dbTake,
      orderBy,
      include: {
        photos: {
          where: { isPrimary: true },
          take: 1,
        },
      },
    });

    let filteredCached = cached;
    if (radius && userCoords) {
      filteredCached = filteredCached.filter((p) => {
        if (!p.latitude || !p.longitude) return false;
        const dist = haversineDistanceMeters(
          userCoords.lat,
          userCoords.lng,
          Number(p.latitude),
          Number(p.longitude),
        );
        return dist <= radius;
      });
    }

    if (sort === 'near_me' && userCoords) {
      filteredCached.sort((a, b) => {
        const distA =
          a.latitude && a.longitude
            ? haversineDistanceMeters(
                userCoords.lat,
                userCoords.lng,
                Number(a.latitude),
                Number(a.longitude),
              )
            : Infinity;
        const distB =
          b.latitude && b.longitude
            ? haversineDistanceMeters(
                userCoords.lat,
                userCoords.lng,
                Number(b.latitude),
                Number(b.longitude),
              )
            : Infinity;
        return distA - distB;
      });
    }

    if (filteredCached.length >= maxLimit || (!q?.trim() && !category)) {
      // Đủ kết quả hoặc tìm kiếm rỗng — trả ngay (SWR), nhưng trigger refresh ngầm nếu có record stale
      const hasStale = filteredCached.some((p) =>
        p.lastUpdated ? Date.now() - p.lastUpdated.getTime() > CACHE_TTL_MS : true,
      );
      if (hasStale && (q?.trim() || category)) {
        const key = this.normalizeSearchKey(dto, maxLimit);
        if (!this.refreshingQueries.has(key)) {
          this.refreshSearchInBackground(dto, key, maxLimit);
        }
      }
      return this.formatSearchResults(filteredCached.slice(0, maxLimit), userCoords);
    }

    // 2. Cache miss → gọi Google Places API (có dedup)
    const key = this.normalizeSearchKey(dto, maxLimit);
    return this.performSearchCacheMissWithDedup(
      dto,
      key,
      maxLimit,
      filteredCached,
      where,
      userCoords,
    );
  }

  /**
   * Thực hiện search cache-miss có dedup để chống bão request.
   */
  private async performSearchCacheMissWithDedup(
    dto: SearchPlacesDto,
    key: string,
    maxLimit: number,
    cached: SearchPlaceRecord[],
    where: Prisma.PlaceCacheWhereInput,
    userCoords?: { lat: number; lng: number },
  ) {
    if (this.searchPromises.has(key)) {
      return this.searchPromises.get(key)!;
    }

    const searchPromise = this.executeSearchCacheMiss(dto, maxLimit, cached, where, userCoords);
    this.searchPromises.set(key, searchPromise);

    try {
      return await searchPromise;
    } finally {
      this.searchPromises.delete(key);
    }
  }

  /**
   * Xử lý gọi Google API, upsert DB, lấy ảnh Wiki và trả kết quả.
   */
  private async executeSearchCacheMiss(
    dto: SearchPlacesDto,
    maxLimit: number,
    cached: SearchPlaceRecord[],
    where: Prisma.PlaceCacheWhereInput,
    userCoords?: { lat: number; lng: number },
  ) {
    const { q, category, radius, sort } = dto;
    let googleQuery = q?.trim() || '';
    if (category && (!googleQuery || !googleQuery.toLowerCase().includes(category.toLowerCase()))) {
      googleQuery = googleQuery ? `${googleQuery} ${category}` : category;
    }

    if (!googleQuery) {
      return this.formatSearchResults(cached.slice(0, maxLimit), userCoords);
    }

    let googleResults: GooglePlace[] = [];

    let timeoutId: NodeJS.Timeout;
    const searchWorker = this.googlePlaces.searchText(googleQuery, maxLimit, userCoords, radius);
    searchWorker.catch((err) =>
      this.logger.debug(
        `Background search fetch failed (after timeout) for "${googleQuery}":`,
        err,
      ),
    );

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () =>
          reject(new Error(`Timeout ${PlacesService.FETCH_TIMEOUT_MS}ms searching ${googleQuery}`)),
        PlacesService.FETCH_TIMEOUT_MS,
      );
    });

    try {
      googleResults = await Promise.race([searchWorker, timeoutPromise]);
    } catch (err) {
      this.logger.debug(`Search fetch failed/timeout for "${googleQuery}":`, err);
      return this.formatSearchResults(cached.slice(0, maxLimit), userCoords);
    } finally {
      clearTimeout(timeoutId!);
    }

    if (googleResults.length === 0) {
      return this.formatSearchResults(cached.slice(0, maxLimit), userCoords);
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

    // 3.5. Thử lấy ảnh Wikipedia & tải lên Cloudinary trong nền (fire-and-forget)
    // KHÔNG await để kết quả tìm kiếm trả về ngay lập tức (< 200ms) cho người dùng
    Promise.all(
      googleResults.map(async (gPlace) => {
        const dbPlace = await this.prisma.placeCache.findUnique({
          where: { googlePlaceId: gPlace.id },
          select: { id: true, name: true },
        });
        if (dbPlace) {
          await this.tryFetchWikipediaPhoto(dbPlace.id, dbPlace.name);
        }
      }),
    ).catch((err) => this.logger.debug('Background wikipedia photo fetch error in search:', err));

    // 4. Lấy lại từ DB theo googlePlaceId (kết hợp các filter tiêu chuẩn)
    const googleIds = googleResults.map((p) => p.id);
    const freshWhere: Prisma.PlaceCacheWhereInput = {
      ...where,
      googlePlaceId: { in: googleIds },
    };
    delete freshWhere.searchText;

    const fresh = await this.prisma.placeCache.findMany({
      where: freshWhere,
      include: {
        photos: {
          where: { isPrimary: true },
          take: 1,
        },
      },
    });

    // Merge cached and fresh, deduplicate by ID
    const mergedMap = new Map();
    [...cached, ...fresh].forEach((p) => mergedMap.set(p.id, p));
    let merged = Array.from(mergedMap.values());

    if (radius && userCoords) {
      merged = merged.filter((p) => {
        if (!p.latitude || !p.longitude) return false;
        const dist = haversineDistanceMeters(
          userCoords.lat,
          userCoords.lng,
          Number(p.latitude),
          Number(p.longitude),
        );
        return dist <= radius;
      });
    }

    if (sort === 'near_me' && userCoords) {
      merged.sort((a, b) => {
        const distA =
          a.latitude && a.longitude
            ? haversineDistanceMeters(
                userCoords.lat,
                userCoords.lng,
                Number(a.latitude),
                Number(a.longitude),
              )
            : Infinity;
        const distB =
          b.latitude && b.longitude
            ? haversineDistanceMeters(
                userCoords.lat,
                userCoords.lng,
                Number(b.latitude),
                Number(b.longitude),
              )
            : Infinity;
        return distA - distB;
      });
    } else if (sort === 'high_rating') {
      merged.sort((a, b) => (Number(b.googleRating) || 0) - (Number(a.googleRating) || 0));
    }

    return this.formatSearchResults(merged.slice(0, maxLimit), userCoords);
  }

  // ─── GET DETAIL ─────────────────────────────────────────────────────────────

  async getByGooglePlaceId(googlePlaceId: string, userId?: number) {
    const includeClause = {
      photos: { orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'desc' as const }] },
      reviews: {
        where: { status: 'ACTIVE' as const },
        select: { rating: true as const },
      },
    };

    const numericId = Number(googlePlaceId);
    const isNumeric =
      !isNaN(numericId) &&
      Number.isInteger(numericId) &&
      numericId > 0 &&
      String(numericId) === String(googlePlaceId).trim();

    const place = isNumeric
      ? await this.prisma.placeCache.findFirst({
          where: { OR: [{ id: numericId }, { googlePlaceId }] },
          include: includeClause,
        })
      : await this.prisma.placeCache.findUnique({
          where: { googlePlaceId },
          include: includeClause,
        });

    // DB miss → fetch từ Google (có dedup + timeout để chống thundering herd)
    if (!place) {
      const fetched = await this.fetchPlaceWithDedup(googlePlaceId, includeClause);
      if (userId && fetched?.id) {
        const fav = await this.prisma.favorite.findUnique({
          where: {
            userId_placeCacheId: {
              userId,
              placeCacheId: fetched.id,
            },
          },
          select: { id: true },
        });
        return {
          ...fetched,
          isFavorited: Boolean(fav),
        };
      }
      return fetched;
    }

    let isFavorited = false;
    if (userId) {
      const fav = await this.prisma.favorite.findUnique({
        where: {
          userId_placeCacheId: {
            userId,
            placeCacheId: place.id,
          },
        },
        select: { id: true },
      });
      isFavorited = Boolean(fav);
    }

    // Lazy refresh (stale-while-revalidate): nếu data cũ hơn TTL → refresh
    // ngầm từ Google, trả data hiện có ngay cho client không phải chờ.
    // ⚠️ Fire-and-forget: chỉ an toàn với long-running server (NestJS).
    //    Nếu migrate sang serverless, cần đổi thành await hoặc dùng queue.
    const isStale = place.lastUpdated
      ? Date.now() - place.lastUpdated.getTime() > CACHE_TTL_MS
      : true; // null = chưa từng đồng bộ với Google
    const isExpired = place.cacheStatus === CacheStatus.EXPIRED;
    const isClosed = place.businessStatus === BusinessStatus.CLOSED_PERMANENTLY;

    if ((isStale || isExpired) && !isClosed && !this.refreshingPlaces.has(googlePlaceId)) {
      this.refreshPlaceFromGoogle(googlePlaceId);
    }

    return this.formatPlaceDetailResponse(place, isFavorited);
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

    // Dùng transaction + dummy update để lock row PlaceCache, chặn Race Condition
    return this.prisma.$transaction(async (tx) => {
      await tx.placeCache.update({
        where: { id: place.id },
        data: { lastUpdated: new Date() },
      });

      const hasExisting = await tx.placePhoto.count({
        where: { placeCacheId: place.id },
      });

      return tx.placePhoto.create({
        data: {
          placeCacheId: place.id,
          url: photoUrl,
          source: PhotoSource.USER_UPLOAD,
          isPrimary: hasExisting === 0,
          uploadedById: userId,
        },
      });
    });
  }

  // ─── CACHE INVALIDATION ────────────────────────────────────────────────────

  /**
   * Admin force refresh — gọi Google API ngay, trả data mới nhất.
   */
  async forceRefresh(googlePlaceId: string) {
    await this.findCacheOrThrow(googlePlaceId);
    await this.refreshPlaceFromGoogle(googlePlaceId);
    return this.getByGooglePlaceId(googlePlaceId);
  }

  /**
   * User báo sai — đánh dấu EXPIRED, không gọi Google ngay (tránh abuse).
   * Lần truy cập tiếp theo sẽ tự refresh.
   */
  async reportInaccuracy(googlePlaceId: string) {
    const place = await this.findCacheOrThrow(googlePlaceId);
    await this.prisma.placeCache.update({
      where: { id: place.id },
      data: { cacheStatus: CacheStatus.EXPIRED },
    });
    return { message: 'Cảm ơn bạn đã báo cáo. Thông tin sẽ được cập nhật sớm.' };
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
            searchText: stripDiacritics(`${item.name} ${item.formattedAddress}`),
            latitude: item.location?.lat,
            longitude: item.location?.lng,
            googleRating: item.rating,
            types: item.types?.join(',') ?? null,
            isCurated: true,
            lastUpdated: new Date(),
          },
          update: {
            name: item.name,
            formattedAddress: item.formattedAddress,
            searchText: stripDiacritics(`${item.name} ${item.formattedAddress}`),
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
    const name = place.displayName?.text ?? '';
    const address = place.formattedAddress ?? '';
    return {
      googlePlaceId: place.id,
      name,
      formattedAddress: address,
      searchText: stripDiacritics(`${name} ${address}`),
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
    const name = place.displayName?.text ?? '';
    const address = place.formattedAddress ?? '';
    return {
      name,
      formattedAddress: address,
      searchText: stripDiacritics(`${name} ${address}`),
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

      const updated = await this.prisma.placeCache.update({
        where: { googlePlaceId },
        data: this.mapGoogleToCacheUpdate(googleData),
        select: { id: true, name: true },
      });

      // Nếu place vẫn chưa có ảnh sau refresh → thử Wikipedia
      const photoCount = await this.prisma.placePhoto.count({
        where: { placeCacheId: updated.id },
      });
      if (photoCount === 0) {
        await this.tryFetchWikipediaPhoto(updated.id, updated.name);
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

    let finalUrl = wikiImage.url;
    try {
      // Tải ảnh Wikipedia lên Cloudinary để tối ưu CDN và không bị lỗi 403 Forbidden trên ứng dụng di động
      finalUrl = await this.cloudinaryService.uploadFromUrl(wikiImage.url, 'wego_places');
    } catch {
      this.logger.warn(
        `Could not upload Wikipedia photo to Cloudinary for place #${placeCacheId}, using direct URL fallback`,
      );
    }

    try {
      await this.prisma.placePhoto.create({
        data: {
          placeCacheId,
          url: finalUrl,
          source: PhotoSource.SEED_WIKIMEDIA,
          isPrimary: true,
          isIllustrative: true, // ảnh Wikipedia = minh họa, không phải ảnh user chụp
          width: wikiImage.width,
          height: wikiImage.height,
        },
      });
      this.logger.log(
        `Wikipedia photo saved for place #${placeCacheId} ("${placeName}"): ${finalUrl}`,
      );
    } catch {
      // Duplicate hoặc lỗi DB → bỏ qua
    }
  }

  // ─── PROMISE CACHE (Thundering Herd Cache-Miss) ────────────────────────────

  /**
   * Gọi Google API lấy chi tiết place, có dedup + timeout.
   * Nếu đã có request đang chạy cho cùng googlePlaceId → chờ chung promise đó.
   * Nếu Google chậm > 10s → reject, xóa khỏi Map để request sau thử lại.
   */
  private async fetchPlaceWithDedup(
    googlePlaceId: string,
    includeClause: Prisma.PlaceCacheInclude,
  ) {
    // Nếu đã có promise đang chạy cho ID này → chờ chung
    if (this.fetchPromises.has(googlePlaceId)) {
      return (await this.fetchPromises.get(googlePlaceId)!) as Awaited<
        ReturnType<PlacesService['fetchPlaceFromGoogleAndSave']>
      >;
    }

    let timeoutId: NodeJS.Timeout;
    const fetchWorker = this.fetchPlaceFromGoogleAndSave(googlePlaceId, includeClause);

    // Gắn .catch() dọn lỗi ngầm để tránh UnhandledPromiseRejection nếu API chết sau khi đã timeout
    fetchWorker.catch((err) =>
      this.logger.debug(`Background fetch failed (after timeout) cho ${googlePlaceId}:`, err),
    );

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () =>
          reject(
            new Error(`Timeout ${PlacesService.FETCH_TIMEOUT_MS}ms fetching ${googlePlaceId}`),
          ),
        PlacesService.FETCH_TIMEOUT_MS,
      );
    });

    const fetchPromise = Promise.race([fetchWorker, timeoutPromise]).finally(() => {
      clearTimeout(timeoutId);
    });

    this.fetchPromises.set(googlePlaceId, fetchPromise);

    try {
      return await fetchPromise;
    } finally {
      this.fetchPromises.delete(googlePlaceId);
    }
  }

  /**
   * Fetch một place từ Google → lưu DB → lấy ảnh Wikipedia → trả data đầy đủ.
   */
  private async fetchPlaceFromGoogleAndSave(
    googlePlaceId: string,
    includeClause: Prisma.PlaceCacheInclude,
  ) {
    const googleData = await this.googlePlaces.getPlaceById(googlePlaceId);
    if (!googleData) {
      throw new NotFoundException('Địa điểm không tồn tại trên Google');
    }

    const created = await this.prisma.placeCache.upsert({
      where: { googlePlaceId },
      create: this.mapGoogleToCache(googleData),
      update: this.mapGoogleToCacheUpdate(googleData),
      select: { id: true, name: true },
    });

    await this.tryFetchWikipediaPhoto(created.id, created.name);

    const place = (await this.prisma.placeCache.findUnique({
      where: { googlePlaceId },
      include: includeClause,
    })) as Prisma.PlaceCacheGetPayload<{
      include: { photos: true; reviews: { select: { rating: true } } };
    }> | null;

    if (!place) throw new NotFoundException('Địa điểm không tồn tại');

    return this.formatPlaceDetailResponse(place);
  }

  /**
   * Chuẩn hóa cấu trúc response chi tiết địa điểm, tính toán rating distribution
   * và map photos DTO đồng nhất giữa cache hit và cache miss.
   */
  private formatPlaceDetailResponse(
    place: Prisma.PlaceCacheGetPayload<{
      include: {
        photos: true;
        reviews: { select: { rating: true } };
      };
    }>,
    isFavorited = false,
  ) {
    const ratings = place.reviews.map((r: { rating: Prisma.Decimal }) => Number(r.rating));
    const userRating =
      ratings.length > 0
        ? Math.round((ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length) * 10) /
          10
        : null;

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
      isFavorited,
      photos: place.photos.map((p) => ({
        id: p.id,
        url: p.url,
        photoUrl: p.url,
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

  // ─── SEARCH BACKGROUND REFRESH (SWR) ──────────────────────────────────────

  /** Normalize key cho search dedup: stripDiacritics + limit + filter params */
  private normalizeSearchKey(dto: SearchPlacesDto, limit: number): string {
    return [
      dto.q ? stripDiacritics(dto.q).trim().toLowerCase().replace(/\s+/g, ' ') : '',
      dto.category || '',
      dto.minRating ?? '',
      dto.radius ?? '',
      dto.tags || '',
      dto.sort || 'relevant',
      dto.lat ? Number(dto.lat).toFixed(2) : '',
      dto.lng ? Number(dto.lng).toFixed(2) : '',
      limit,
    ].join('::');
  }

  /**
   * Background refresh cho search — fire-and-forget.
   * Gọi Google searchText và upsert kết quả vào DB.
   */
  private refreshSearchInBackground(dto: SearchPlacesDto, key: string, limit: number): void {
    this.refreshingQueries.add(key);
    let googleQuery = dto.q?.trim() || '';
    if (
      dto.category &&
      (!googleQuery || !googleQuery.toLowerCase().includes(dto.category.toLowerCase()))
    ) {
      googleQuery = googleQuery ? `${googleQuery} ${dto.category}` : dto.category;
    }
    if (!googleQuery) {
      this.refreshingQueries.delete(key);
      return;
    }

    const userCoords =
      dto.lat !== undefined &&
      dto.lng !== undefined &&
      !isNaN(Number(dto.lat)) &&
      !isNaN(Number(dto.lng))
        ? { lat: Number(dto.lat), lng: Number(dto.lng) }
        : undefined;

    this.googlePlaces
      .searchText(googleQuery, limit, userCoords, dto.radius)
      .then((results) =>
        Promise.all(
          results.map((place) =>
            this.prisma.placeCache.upsert({
              where: { googlePlaceId: place.id },
              create: this.mapGoogleToCache(place),
              update: this.mapGoogleToCacheUpdate(place),
            }),
          ),
        ),
      )
      .then(() => this.logger.log(`Background search refresh completed for "${googleQuery}"`))
      .catch((err) =>
        this.logger.warn(
          `Background search refresh failed for "${googleQuery}": ${err instanceof Error ? err.message : err}`,
        ),
      )
      .finally(() => this.refreshingQueries.delete(key));
  }

  // ─── CLEANUP (EVICTION) ───────────────────────────────────────────────────

  /**
   * Dọn record không được truy cập > 6 tháng.
   * Bảo vệ seed data (isCurated = true).
   * @param dryRun true = chỉ trả danh sách sẽ xóa, không xóa thật
   */
  async cleanupStaleRecords(dryRun = true) {
    const sixMonthsAgo = new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000);

    const candidates = await this.prisma.placeCache.findMany({
      where: {
        lastUpdated: { lt: sixMonthsAgo },
        isCurated: false,
      },
      select: { id: true, googlePlaceId: true, name: true, lastUpdated: true },
    });

    if (dryRun) {
      this.logger.log(`[Cleanup DRY-RUN] Tìm thấy ${candidates.length} record đủ điều kiện xóa`);
      return { dryRun: true, count: candidates.length, records: candidates };
    }

    // Xóa thật — cascade xóa PlacePhoto + PlaceReview
    const deleted = await this.prisma.placeCache.deleteMany({
      where: {
        id: { in: candidates.map((c) => c.id) },
      },
    });

    this.logger.warn(`[Cleanup] Đã xóa ${deleted.count} record cũ > 6 tháng`);
    return { dryRun: false, deleted: deleted.count };
  }

  private formatSearchResults(
    places: SearchPlaceRecord[],
    userCoords?: { lat: number; lng: number },
  ): PlaceSearchResponse {
    return {
      success: true,
      total: places.length,
      data: places.map((p) => {
        let distance: number | null = null;
        if (userCoords && p.latitude && p.longitude) {
          distance = Math.round(
            haversineDistanceMeters(
              userCoords.lat,
              userCoords.lng,
              Number(p.latitude),
              Number(p.longitude),
            ),
          );
        }

        return {
          id: p.id,
          googlePlaceId: p.googlePlaceId,
          name: p.name,
          formattedAddress: p.formattedAddress,
          latitude: p.latitude,
          longitude: p.longitude,
          location: {
            lat: p.latitude ? Number(p.latitude) : null,
            lng: p.longitude ? Number(p.longitude) : null,
          },
          distance,
          rating: p.googleRating ? Number(p.googleRating) : null,
          types: p.types ? p.types.split(',').map((t: string) => t.trim()) : [],
          googleMapsUri: p.googleMapsUri,
          businessStatus: p.businessStatus,
          photos: p.photos.map((photo) => ({
            url: photo.url,
            photoUrl: photo.url,
            source: photo.source,
            isIllustrative: photo.isIllustrative,
          })),
          primaryPhoto: p.photos?.[0]
            ? {
                url: p.photos[0].url,
                source: p.photos[0].source,
                isIllustrative: p.photos[0].isIllustrative,
              }
            : null,
        };
      }),
    };
  }

  /**
   * Lưu hoặc bỏ lưu địa điểm yêu thích (Toggle).
   * placeIdentifier có thể là placeCacheId (số) hoặc googlePlaceId (chuỗi).
   */
  async toggleFavorite(placeIdentifier: string | number, userId: number) {
    let placeCache = null;
    const numericId = Number(placeIdentifier);
    if (
      !isNaN(numericId) &&
      Number.isInteger(numericId) &&
      numericId > 0 &&
      String(numericId) === String(placeIdentifier).trim()
    ) {
      placeCache = await this.prisma.placeCache.findUnique({ where: { id: numericId } });
    } else {
      const googlePlaceId = String(placeIdentifier).trim();
      placeCache = await this.prisma.placeCache.findUnique({ where: { googlePlaceId } });
      if (!placeCache) {
        try {
          await this.getByGooglePlaceId(googlePlaceId);
          placeCache = await this.prisma.placeCache.findUnique({ where: { googlePlaceId } });
        } catch {
          // Bỏ qua nếu Google không tìm thấy
        }
      }
    }

    if (!placeCache) {
      throw new NotFoundException('Không tìm thấy thông tin địa điểm');
    }

    const existing = await this.prisma.favorite.findUnique({
      where: {
        userId_placeCacheId: {
          userId,
          placeCacheId: placeCache.id,
        },
      },
    });

    if (existing) {
      await this.prisma.favorite.delete({ where: { id: existing.id } });
      return { isFavorite: false, message: 'Đã bỏ lưu địa điểm khỏi danh sách yêu thích' };
    } else {
      await this.prisma.favorite.create({
        data: {
          userId,
          placeCacheId: placeCache.id,
        },
      });
      return { isFavorite: true, message: 'Đã lưu địa điểm vào danh sách yêu thích' };
    }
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
