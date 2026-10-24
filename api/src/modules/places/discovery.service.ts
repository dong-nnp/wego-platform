import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { GooglePlacesService, GooglePlace } from './google-places.service';
import { PlacesService } from './places.service';
import { SerperService } from './serper.service';
import { GroqService } from '../ai/groq.service';
import { SourceImageExtractorService } from './source-image-extractor.service';
import {
  DiscoveryResponseDto,
  DiscoveryPlaceItemDto,
  DiscoverySourceDto,
  GetDiscoveryPlacesQueryDto,
} from './dto/discovery.dto';

export interface NormalizedSource {
  sourceId: string;
  url: string;
  title: string;
  snippet: string;
  publishedDate: Date | null;
  dateLabel: string;
  isRecent: boolean;
}

export interface AIDiscoveryCandidate {
  placeName: string;
  administrativeArea: string; // Tỉnh / Thành phố cụ thể (ví dụ: "Lâm Đồng", "Kon Tum", "Kiên Giang")
  regionName: string; // Vùng địa lý (ví dụ: "Tây Nguyên", "Đồng bằng sông Cửu Long")
  placeType: 'REGION' | 'SPECIFIC';
  category: 'nature' | 'beach' | 'city' | 'culture';
  badge: string;
  reason: string;
  sourceIds: string[];
}

export interface VerifiedDiscoveryCandidate extends AIDiscoveryCandidate {
  googlePlaceId: string;
  placeCacheId: number;
}

@Injectable()
export class DiscoveryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DiscoveryService.name);

  /** Guard chống chạy trùng (MVP: in-memory. Khi chạy multi-instance: dùng DB advisory lock) */
  private isRefreshing = false;
  private retryCount = 0;
  private readonly MAX_RETRIES = 2;
  private retryTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly serperService: SerperService,
    private readonly googlePlacesService: GooglePlacesService,
    private readonly placesService: PlacesService,
    private readonly groqService: GroqService,
    private readonly sourceImageExtractor: SourceImageExtractorService,
  ) {}

  async onModuleInit() {
    // Kiểm tra xem đã có dữ liệu discovery chưa, nếu chưa có thì trigger khởi tạo nền
    const count = await this.prisma.discoveryPlace.count({ where: { isActive: true } });
    if (count === 0) {
      this.logger.log('Chưa có dữ liệu DiscoveryPlace active. Lên lịch chạy discovery ban đầu...');
      // Chạy ngầm sau 5 giây để server khởi động hoàn tất
      setTimeout(() => {
        this.refreshDiscovery().catch((err) =>
          this.logger.error('Khởi tạo discovery ban đầu thất bại:', err),
        );
      }, 5000);
    } else {
      // Nguồn 2: Tự động trích xuất ảnh thật từ bài viết nguồn cho các điểm đến discovery đang active
      setTimeout(() => {
        this.enrichExistingDiscoveryWithRealPhotos().catch((err) =>
          this.logger.debug('Lỗi enrich ảnh thật discovery:', err),
        );
      }, 4000);
    }
  }

  onModuleDestroy() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. CRON JOB & RETRY SCHEDULING
  // ─────────────────────────────────────────────────────────────────────────────

  /** Chạy tự động mỗi Thứ Hai lúc 03:00 sáng */
  @Cron('0 3 * * 1')
  async handleWeeklyCron() {
    this.logger.log('⏰ Trigger weekly discovery refresh cron job...');
    await this.refreshDiscovery();
  }

  /** Manual trigger (cho test / admin) */
  async triggerRefresh(): Promise<{ success: boolean; message: string }> {
    if (this.isRefreshing) {
      return { success: false, message: 'Discovery refresh đang chạy, vui lòng thử lại sau.' };
    }
    this.refreshDiscovery().catch((err) =>
      this.logger.error('Lỗi khi trigger discovery thủ công:', err),
    );
    return { success: true, message: 'Đã bắt đầu tiến trình discovery refresh.' };
  }

  /** Lập lịch retry có giới hạn (15 phút, 60 phút) */
  private scheduleRetry() {
    this.retryCount++;
    if (this.retryCount > this.MAX_RETRIES) {
      this.logger.error(
        `Đã thử lại ${this.MAX_RETRIES} lần nhưng vẫn thất bại. Dừng retry đợt này.`,
      );
      this.retryCount = 0;
      return;
    }

    const delayMs = this.retryCount === 1 ? 15 * 60 * 1000 : 60 * 60 * 1000;
    const delayMinutes = delayMs / 60000;
    this.logger.warn(
      `Lên lịch retry lần ${this.retryCount}/${this.MAX_RETRIES} sau ${delayMinutes} phút.`,
    );

    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
    }

    this.retryTimer = setTimeout(() => {
      this.logger.log(`🔄 Bắt đầu retry refresh discovery (lần ${this.retryCount})...`);
      this.refreshDiscovery().catch((err) =>
        this.logger.error(`Retry lần ${this.retryCount} thất bại:`, err),
      );
    }, delayMs);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. MAIN PIPELINE (ATOMIC SWAP & FALLBACK)
  // ─────────────────────────────────────────────────────────────────────────────

  async refreshDiscovery(): Promise<void> {
    if (this.isRefreshing) {
      this.logger.warn('Discovery refresh already in progress, skipping execution.');
      return;
    }

    this.isRefreshing = true;

    try {
      this.logger.log('=== Bắt đầu tiến trình Refresh Discovery Places ===');

      // 1. Thu thập và chuẩn hóa bài viết du lịch gần đây
      const sources = await this.fetchRecentTravelContent();
      if (sources.length === 0) {
        throw new Error('Không thu thập được nội dung du lịch nào từ Search API.');
      }

      const sourcesMap = new Map<string, NormalizedSource>();
      for (const s of sources) {
        sourcesMap.set(s.sourceId, s);
      }

      // 2. AI phân tích đề xuất địa điểm (chỉ tham chiếu sourceIds)
      const aiCandidates = await this.askAI(sources);
      this.logger.log(`AI đề xuất ${aiCandidates.length} ứng viên.`);

      // 3. Validate AI output (chỉ giữ candidate có nguồn hợp lệ & có bằng chứng mới <= 30 ngày)
      const validatedCandidates = this.validateAIOutput(aiCandidates, sourcesMap);
      this.logger.log(`Sau validation: ${validatedCandidates.length} ứng viên đạt chuẩn.`);

      if (validatedCandidates.length === 0) {
        throw new Error('Không có ứng viên nào vượt qua bước kiểm tra nguồn mới.');
      }

      // 4. Đối chiếu và xác minh trên Google Places (best match + tách tỉnh/thành)
      const verifiedPlaces = await this.verifyOnGooglePlaces(validatedCandidates);
      this.logger.log(`Google Places xác minh thành công ${verifiedPlaces.length} địa điểm.`);

      if (verifiedPlaces.length === 0) {
        this.logger.warn(
          'Không xác minh được địa điểm nào trên Google Places. Giữ nguyên danh sách cũ.',
        );
        return;
      }

      // 5. Loại trùng googlePlaceId
      const uniquePlaces: VerifiedDiscoveryCandidate[] = [];
      const seenPlaceIds = new Set<string>();
      for (const p of verifiedPlaces) {
        if (!seenPlaceIds.has(p.googlePlaceId)) {
          seenPlaceIds.add(p.googlePlaceId);
          uniquePlaces.push(p);
        }
      }

      // 6. Atomic Swap trong Database Transaction
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 ngày

      await this.prisma.$transaction(async (tx) => {
        // Deactivate toàn bộ danh sách cũ
        await tx.discoveryPlace.updateMany({
          where: { isActive: true },
          data: { isActive: false },
        });

        // Tạo batch mới
        await tx.discoveryPlace.createMany({
          data: uniquePlaces.map((place, idx) => ({
            googlePlaceId: place.googlePlaceId,
            placeCacheId: place.placeCacheId,
            placeType: place.placeType,
            badge: place.badge || 'Đang được quan tâm',
            reason: place.reason,
            category: place.category,
            sources: place.sourceIds.map((id) => {
              const src = sourcesMap.get(id);
              return {
                sourceId: id,
                url: src?.url ?? '',
                title: src?.title ?? '',
                publishedDate: src?.publishedDate?.toISOString() ?? null,
                isRecent: src?.isRecent ?? false,
              };
            }),
            displayOrder: idx,
            generatedAt: now,
            expiresAt,
            isActive: true,
          })),
        });
      });

      this.logger.log(
        `✅ Hoàn thành refresh discovery: ${uniquePlaces.length} địa điểm mới đã active.`,
      );

      // Nguồn 2: Trích xuất ảnh thật từ bài viết nguồn (og:image) và gán vào PlacePhoto
      Promise.all(
        uniquePlaces.map(async (p) => {
          const urls = p.sourceIds.map((id) => sourcesMap.get(id)?.url).filter(Boolean) as string[];
          await this.sourceImageExtractor.attachSourcePhotoToPlace(
            p.placeCacheId,
            urls,
            undefined,
            { venueName: p.placeName, city: p.administrativeArea, activityTitle: p.badge },
          );
        }),
      ).catch((err) =>
        this.logger.debug('Lỗi trích xuất ảnh thật bài viết nguồn discovery sau refresh:', err),
      );

      // Reset retry count khi thành công
      this.retryCount = 0;
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
    } catch (error) {
      this.logger.error('❌ Discovery refresh gặp sự cố:', error);
      // Lên lịch retry nếu còn quota
      this.scheduleRetry();
    } finally {
      this.isRefreshing = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. FETCH & NORMALIZE CONTENT (<= 30 NGÀY)
  // ─────────────────────────────────────────────────────────────────────────────

  async fetchRecentTravelContent(): Promise<NormalizedSource[]> {
    const currentMonth = new Date().getMonth() + 1;
    const currentYear = new Date().getFullYear();

    const queries = [
      `địa điểm du lịch mới nổi tháng ${currentMonth} năm ${currentYear} Việt Nam`,
      `điểm đến hot nhất gần đây Việt Nam review`,
      `xu hướng du lịch Việt Nam ${currentYear}`,
      `địa điểm du lịch thiên nhiên biển đảo đẹp nhất Việt Nam ${currentYear}`,
      `kinh nghiệm du lịch khám phá văn hóa di sản Việt Nam gần đây`,
    ];

    const results: NormalizedSource[] = [];
    let idCounter = 1;
    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    for (const q of queries) {
      const organic = await this.serperService.search(q, { num: 12, gl: 'vn', hl: 'vi' });

      for (const item of organic) {
        const parsedDate = this.parseDate(item.date);
        const isRecent = parsedDate ? now - parsedDate.getTime() <= thirtyDaysMs : false;

        results.push({
          sourceId: `src_${idCounter++}`,
          url: item.link,
          title: item.title,
          snippet: item.snippet,
          publishedDate: parsedDate,
          dateLabel: parsedDate
            ? parsedDate.toISOString().slice(0, 10)
            : item.date || 'không xác định',
          isRecent,
        });
      }
    }

    // Nếu Serper không có cấu hình hoặc search không ra bài, dùng curated recent fallback
    if (results.length === 0) {
      this.logger.warn(
        'Dùng dữ liệu fallback du lịch xu hướng gần đây cho môi trường phát triển/seed.',
      );
      return this.getFallbackRecentSources();
    }

    // Deduplicate theo URL
    const seenUrls = new Set<string>();
    const deduplicated: NormalizedSource[] = [];
    for (const r of results) {
      if (!seenUrls.has(r.url)) {
        seenUrls.add(r.url);
        deduplicated.push(r);
      }
    }

    return deduplicated;
  }

  /** Phân tích và chuẩn hóa ngày đăng */
  private parseDate(rawDate?: string): Date | null {
    if (!rawDate) return null;
    const trimmed = rawDate.trim().toLowerCase();
    const now = new Date();

    // 1. Dạng tương đối: "2 days ago", "1 ngày trước", "3 hours ago"
    const hoursMatch = trimmed.match(/(\d+)\s*(giờ|hour|hours)\s*(trước|ago)?/);
    if (hoursMatch) {
      const hours = parseInt(hoursMatch[1], 10);
      return new Date(now.getTime() - hours * 60 * 60 * 1000);
    }

    const daysMatch = trimmed.match(/(\d+)\s*(ngày|day|days)\s*(trước|ago)?/);
    if (daysMatch) {
      const days = parseInt(daysMatch[1], 10);
      return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    }

    const weeksMatch = trimmed.match(/(\d+)\s*(tuần|week|weeks)\s*(trước|ago)?/);
    if (weeksMatch) {
      const weeks = parseInt(weeksMatch[1], 10);
      return new Date(now.getTime() - weeks * 7 * 24 * 60 * 60 * 1000);
    }

    const monthsMatch = trimmed.match(/(\d+)\s*(tháng|month|months)\s*(trước|ago)?/);
    if (monthsMatch) {
      const months = parseInt(monthsMatch[1], 10);
      return new Date(now.getTime() - months * 30 * 24 * 60 * 60 * 1000);
    }

    // 2. Dạng ngày chuẩn hoặc ngày tiếng Anh (ví dụ "Sep 20, 2026")
    const parsed = new Date(rawDate);
    if (!isNaN(parsed.getTime())) {
      return parsed;
    }

    return null;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. AI PROMPT & VALIDATION
  // ─────────────────────────────────────────────────────────────────────────────

  async askAI(sources: NormalizedSource[]): Promise<AIDiscoveryCandidate[]> {
    const compactSources = sources.map((s) => ({
      sourceId: s.sourceId,
      title: s.title,
      snippet: s.snippet,
      dateLabel: s.dateLabel,
      isRecent: s.isRecent,
    }));

    const systemPrompt = `Bạn là chuyên gia phân tích xu hướng du lịch tại Việt Nam cho nền tảng WEGO.
Nhiệm vụ của bạn là đọc các bài viết được cung cấp và trích xuất danh sách 18 đến 25 địa điểm du lịch nổi bật, trải dài khắp các vùng miền Việt Nam (Bắc, Trung, Nam, Tây Nguyên) và đa dạng các nhóm chủ đề (thiên nhiên, biển đảo, văn hóa, thành phố).

QUY TẮC BẮT BUỘC:
1. CHỈ sử dụng thông tin và sourceId từ danh sách bài viết được cung cấp. Tuyệt đối KHÔNG tự tạo sourceId ngoài danh sách.
2. Ưu tiên cao nhất các địa điểm có nguồn mang nhãn isRecent: true (trong vòng 30 ngày qua).
3. Phân biệt rõ loại địa điểm (placeType):
   - 'REGION': vùng hoặc thị trấn du lịch rộng (ví dụ: Măng Đen, Phú Quốc, Sapa, Tà Xùa, Côn Đảo).
   - 'SPECIFIC': địa điểm tham quan hoặc cơ sở cụ thể (ví dụ: Bảo tàng Chứng tích Chiến tranh, Đồi chè Cầu Đất, Cổng Trời Đông Giang).
4. Phải chỉ rõ 'administrativeArea' là Tỉnh hoặc Thành phố cụ thể (ví dụ: "Kon Tum", "Lâm Đồng", "Kiên Giang", "Đà Nẵng", "Quảng Nam", "Sơn La", "Hà Giang", "Bình Thuận") để đối chiếu bản đồ.
5. 'category' chỉ được là một trong: 'nature', 'beach', 'city', 'culture'.
6. 'badge': Nếu có từ 2 sourceIds trở lên thì đặt "Đang được quan tâm" hoặc "Thịnh hành". Nếu chỉ có 1 sourceId thì đặt "Được giới thiệu gần đây".
7. Trả về định dạng JSON thuần (KHÔNG bọc trong markdown block, không chú thích văn bản).

ĐỊNH DẠNG JSON MẪU:
[
  {
    "placeName": "Măng Đen",
    "administrativeArea": "Kon Tum",
    "regionName": "Tây Nguyên",
    "placeType": "REGION",
    "category": "nature",
    "badge": "Đang được quan tâm",
    "reason": "Khí hậu mát mẻ và rừng thông nguyên sinh được nhiều du khách tìm kiếm trong tháng này.",
    "sourceIds": ["src_1", "src_2"]
  }
]`;

    const userPrompt = `Dưới đây là các nguồn bài viết du lịch gần đây:\n${JSON.stringify(compactSources, null, 2)}\n\nHãy phân tích và trả về danh sách JSON các địa điểm đang được quan tâm (từ 18 đến 25 địa điểm):`;

    try {
      const response = await this.groqService.chatCompletion(
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        {
          temperature: 0.2,
          maxTokens: 4000,
          jsonMode: true,
        },
      );

      let cleanJson = response.content.trim();
      if (cleanJson.startsWith('```json')) {
        cleanJson = cleanJson.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleanJson.startsWith('```')) {
        cleanJson = cleanJson.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }

      const parsed = JSON.parse(cleanJson);
      return Array.isArray(parsed) ? parsed : parsed.places || parsed.destinations || [];
    } catch (error) {
      this.logger.error('Lỗi khi gọi Groq AI để phân tích điểm đến:', error);
      return [];
    }
  }

  validateAIOutput(
    candidates: AIDiscoveryCandidate[],
    sourcesMap: Map<string, NormalizedSource>,
  ): AIDiscoveryCandidate[] {
    const validated: AIDiscoveryCandidate[] = [];

    for (const item of candidates) {
      if (!item.placeName || !item.administrativeArea) continue;

      // 1. Lọc và loại bỏ các sourceId không tồn tại trong backend
      const validSourceIds = (item.sourceIds || []).filter((id) => sourcesMap.has(id));
      if (validSourceIds.length === 0) {
        // Không có nguồn hợp lệ nào -> Loại bỏ candidate
        continue;
      }

      // 2. Kiểm tra phải có ít nhất 1 nguồn mới (<= 30 ngày)
      const hasRecentProof = validSourceIds.some((id) => sourcesMap.get(id)?.isRecent);
      if (!hasRecentProof) {
        // Không có nguồn mới chứng minh xu hướng -> Loại bỏ
        this.logger.debug(
          `Loại candidate "${item.placeName}" vì không có nguồn chứng minh trong vòng 30 ngày.`,
        );
        continue;
      }

      validated.push({
        ...item,
        placeType: item.placeType === 'REGION' ? 'REGION' : 'SPECIFIC',
        category: ['nature', 'beach', 'city', 'culture'].includes(item.category)
          ? item.category
          : 'nature',
        sourceIds: validSourceIds,
      });
    }

    return validated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. GOOGLE PLACES VERIFICATION (BEST MATCH & SEPARATE PROVINCE/CITY)
  // ─────────────────────────────────────────────────────────────────────────────

  async verifyOnGooglePlaces(
    candidates: AIDiscoveryCandidate[],
  ): Promise<VerifiedDiscoveryCandidate[]> {
    const verified: VerifiedDiscoveryCandidate[] = [];

    for (const candidate of candidates) {
      try {
        // Tách rõ tên địa điểm và tỉnh/thành để tìm kiếm chính xác
        const searchQuery = `${candidate.placeName}, ${candidate.administrativeArea}`;
        const searchResults = await this.googlePlacesService.searchText(searchQuery, 5);

        if (!searchResults || searchResults.length === 0) {
          continue;
        }

        const match = this.findBestMatch(candidate, searchResults);
        if (!match) {
          continue;
        }

        // Tạo hoặc lấy từ PlaceCache
        const cached = await this.placesService.getByGooglePlaceId(match.id);
        if (!cached || !cached.id) {
          continue;
        }

        verified.push({
          ...candidate,
          googlePlaceId: match.id,
          placeCacheId: cached.id,
        });
      } catch (err) {
        this.logger.warn(`Lỗi verify Google Places cho "${candidate.placeName}":`, err);
      }
    }

    return verified;
  }

  private findBestMatch(
    candidate: AIDiscoveryCandidate,
    places: GooglePlace[],
  ): GooglePlace | null {
    let bestMatch: GooglePlace | null = null;
    let highestScore = 0;

    for (const place of places) {
      // Nếu là SPECIFIC thì không lấy địa điểm đã đóng cửa vĩnh viễn
      if (candidate.placeType === 'SPECIFIC' && place.businessStatus === 'CLOSED_PERMANENTLY') {
        continue;
      }

      const placeName = place.displayName?.text || '';
      const address = place.formattedAddress || '';

      const nameScore = this.calculateStringSimilarity(candidate.placeName, placeName);
      const locationScore = this.matchesProvinceOrCity(candidate.administrativeArea, address)
        ? 1.0
        : 0.0;

      // Điểm tổng hợp: 70% tên, 30% vị trí tỉnh/thành
      const totalScore = nameScore * 0.7 + locationScore * 0.3;

      if (totalScore >= 0.65 && totalScore > highestScore) {
        highestScore = totalScore;
        bestMatch = place;
      }
    }

    return bestMatch;
  }

  private calculateStringSimilarity(str1: string, str2: string): number {
    const s1 = this.normalizeText(str1);
    const s2 = this.normalizeText(str2);

    if (s1 === s2) return 1.0;
    if (s1.includes(s2) || s2.includes(s1)) return 0.85;

    const words1 = new Set(s1.split(/\s+/).filter(Boolean));
    const words2 = new Set(s2.split(/\s+/).filter(Boolean));

    let intersection = 0;
    for (const w of words1) {
      if (words2.has(w)) intersection++;
    }

    const union = new Set([...words1, ...words2]).size;
    return union > 0 ? intersection / union : 0;
  }

  private matchesProvinceOrCity(adminArea: string, formattedAddress: string): boolean {
    const area = this.normalizeText(adminArea);
    const addr = this.normalizeText(formattedAddress);
    return addr.includes(area);
  }

  private normalizeText(str: string): string {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 6. QUERY DISCOVERY PLACES FOR CLIENT (GET /places/discovery)
  // ─────────────────────────────────────────────────────────────────────────────

  async getDiscoveryPlaces(query: GetDiscoveryPlacesQueryDto): Promise<DiscoveryResponseDto> {
    const limit = query.limit ?? 10;
    const category = query.category?.trim();

    // Lấy các bản ghi active mới nhất
    const records = await this.prisma.discoveryPlace.findMany({
      where: {
        isActive: true,
        ...(category ? { category } : {}),
      },
      include: {
        placeCache: {
          include: {
            photos: {
              where: { isPrimary: true },
              take: 1,
            },
            reviews: {
              where: { status: 'ACTIVE' },
              select: { rating: true },
            },
          },
        },
      },
      orderBy: { displayOrder: 'asc' },
      take: limit,
    });

    if (records.length === 0) {
      return {
        data: [],
        updatedAt: null,
        isStale: false,
        expiresAt: null,
      };
    }

    const firstRecord = records[0];
    const generatedAt = firstRecord.generatedAt;
    const expiresAt = firstRecord.expiresAt;
    const now = Date.now();

    // Kiểm tra thời hạn 14 ngày: nếu dữ liệu quá 14 ngày -> trả data rỗng để ẩn section
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    if (now - generatedAt.getTime() > fourteenDaysMs) {
      this.logger.warn('Dữ liệu discovery đã vượt quá 14 ngày. Trả về danh sách rỗng (stale).');
      return {
        data: [],
        updatedAt: generatedAt.toISOString(),
        isStale: true,
        expiresAt: expiresAt.toISOString(),
      };
    }

    // Đánh dấu isStale nếu đã quá hạn 7 ngày ban đầu
    const isStale = now > expiresAt.getTime();

    const data: DiscoveryPlaceItemDto[] = records.map((record) => {
      const cache = record.placeCache;

      // Tính rating & review count CHỈ từ WEGO
      const wegoReviews = cache.reviews || [];
      const wegoReviewCount = wegoReviews.length;
      const wegoRating =
        wegoReviewCount > 0
          ? Number(
              (
                wegoReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / wegoReviewCount
              ).toFixed(1),
            )
          : null;

      const primaryPhotoUrl = cache.photos?.[0]?.url || null;

      const sourcesList = (record.sources as unknown as DiscoverySourceDto[]) || [];

      return {
        id: record.id,
        googlePlaceId: record.googlePlaceId,
        placeType: record.placeType as 'REGION' | 'SPECIFIC',
        badge: record.badge,
        reason: record.reason,
        category: record.category,
        sources: sourcesList,
        displayOrder: record.displayOrder,
        updatedAt: record.generatedAt.toISOString(),
        name: cache.name,
        formattedAddress: cache.formattedAddress || '',
        primaryPhoto: primaryPhotoUrl ? { url: primaryPhotoUrl } : null,
        latitude: cache.latitude ? Number(cache.latitude) : null,
        longitude: cache.longitude ? Number(cache.longitude) : null,
        wegoRating,
        wegoReviewCount,
      };
    });

    return {
      data,
      updatedAt: generatedAt.toISOString(),
      isStale,
      expiresAt: expiresAt.toISOString(),
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. FALLBACK SOURCES CHO MÔI TRƯỜNG DEV / SEED
  // ─────────────────────────────────────────────────────────────────────────────

  private getFallbackRecentSources(): NormalizedSource[] {
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

    return [
      {
        sourceId: 'src_1',
        url: 'https://vnexpress.net/du-lich-mang-den-mua-san-may-dep-nhat-nam',
        title: 'Măng Đen vào mùa săn mây và hoa dã quỳ đẹp ngỡ ngàng',
        snippet:
          'Thị trấn Măng Đen Kon Tum thu hút lượng lớn du khách trẻ gần đây nhờ khí hậu se lạnh và các đồi sim, thung lũng thông mộng mơ.',
        publishedDate: threeDaysAgo,
        dateLabel: threeDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_2',
        url: 'https://znews.vn/du-lich-da-lat-trai-nghiem-mua-hong-chin-cau-dat',
        title: 'Đà Lạt mùa hồng chín Cầu Đất gây sốt trên mạng xã hội',
        snippet:
          'Các vườn hồng trĩu quả quanh đồi chè Cầu Đất Lâm Đồng đang là tâm điểm check-in của giới trẻ với hàng chục ngàn lượt chia sẻ.',
        publishedDate: fiveDaysAgo,
        dateLabel: fiveDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_3',
        url: 'https://tuoitre.vn/phu-quoc-vao-mua-bien-em-dep-nhat-trong-nam',
        title: 'Phú Quốc bước vào mùa biển lặng, nước trong vắt',
        snippet:
          'Bãi Sao và các hòn đảo phía Nam Kiên Giang ghi nhận lượng đặt phòng tăng mạnh khi thời tiết chuyển sang mùa đẹp nhất.',
        publishedDate: tenDaysAgo,
        dateLabel: tenDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_4',
        url: 'https://kenh14.vn/kham-pha-ta-xua-mua-bien-may-bong-benh',
        title: 'Tà Xùa Sơn La bồng bềnh mùa săn mây lý tưởng cuối năm',
        snippet:
          'Đỉnh Gió và Sống lưng Khủng long tại Tà Xùa đang được các nhóm phượt săn đón với tỷ lệ gặp biển mây cao kỷ lục.',
        publishedDate: threeDaysAgo,
        dateLabel: threeDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_5',
        url: 'https://thanhnien.vn/du-lich-ninh-binh-kham-pha-trang-an-thu-hut-khach-quoc-te',
        title: 'Tràng An Ninh Bình lọt top điểm đến thiên nhiên ngoạn mục',
        snippet:
          'Khu du lịch sinh thái Tràng An tiếp tục giữ vững vị trí hàng đầu nhờ cảnh quan di sản và dịch vụ chèo thuyền thuyền truyền thống.',
        publishedDate: fiveDaysAgo,
        dateLabel: fiveDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_6',
        url: 'https://vnexpress.net/ha-giang-mua-hoa-tam-giac-mach-no-ro',
        title: 'Hà Giang rực rỡ mùa hoa tam giác mạch trên cao nguyên đá',
        snippet:
          'Đèo Mã Pí Lèng và dòng sông Nho Quế tại Hà Giang đón lượng khách tham quan kỷ lục vào mùa hoa nở rộ.',
        publishedDate: twoDaysAgo,
        dateLabel: twoDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_7',
        url: 'https://znews.vn/pho-co-hoi-an-lung-linh-dem-hoa-dang',
        title: 'Phố cổ Hội An quyến rũ du khách trong đêm rằm hoa đăng',
        snippet:
          'Hội An Quảng Nam tiếp tục là điểm hẹn văn hóa nổi tiếng với các hoạt động trải nghiệm chèo thuyền thả đèn trên sông Hoài.',
        publishedDate: sevenDaysAgo,
        dateLabel: sevenDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_8',
        url: 'https://tuoitre.vn/dao-con-dao-thien-duong-nghi-duong-hoang-so',
        title: 'Côn Đảo điểm đến chữa lành lý tưởng với biển xanh hoang sơ',
        snippet:
          'Bãi Đầm Trầu và Vườn quốc gia Côn Đảo Bà Rịa - Vũng Tàu thu hút khách yêu thiên nhiên và mong muốn tìm không gian thanh bình.',
        publishedDate: fiveDaysAgo,
        dateLabel: fiveDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_9',
        url: 'https://kenh14.vn/check-in-mui-ne-doi-cat-bay-phan-thiet',
        title: 'Mũi Né Bình Thuận sôi động với các tour xe jeep đồi cát',
        snippet:
          'Đồi Cát Trắng Bàu Trắng và cung đường ven biển Phan Thiết ghi nhận sức hút lớn từ giới trẻ yêu thích chụp ảnh và khám phá.',
        publishedDate: threeDaysAgo,
        dateLabel: threeDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_10',
        url: 'https://vnexpress.net/kham-pha-quy-nhon-ky-co-eo-gio',
        title: 'Quy Nhơn Bình Định mùa nắng đẹp khám phá Kỳ Co Eo Gió',
        snippet:
          'Cung đường đi bộ ven biển Eo Gió và làn nước ngọc bích tại Kỳ Co làm say lòng du khách yêu biển miền Trung.',
        publishedDate: sevenDaysAgo,
        dateLabel: sevenDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_11',
        url: 'https://thanhnien.vn/pu-luong-thanh-hoa-mua-lua-chin-vang-ong',
        title: 'Pù Luông Thanh Hóa mùa lúa chín vàng óng thung lũng',
        snippet:
          'Khu bảo tồn thiên nhiên Pù Luông với các khu nghỉ dưỡng sinh thái ngắm ruộng bậc thang là lựa chọn nghỉ dưỡng cuối tuần hàng đầu.',
        publishedDate: twoDaysAgo,
        dateLabel: twoDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_12',
        url: 'https://znews.vn/kham-pha-dao-ly-son-quang-ngai',
        title: 'Đảo Lý Sơn Quảng Ngãi kỳ quan núi lửa triệu năm giữa đại dương',
        snippet:
          'Cổng Tò Vò và đỉnh núi Thới Lới tại đảo ngọc Lý Sơn đem lại trải nghiệm ngắm bình minh tuyệt mỹ không thể bỏ lỡ.',
        publishedDate: tenDaysAgo,
        dateLabel: tenDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_13',
        url: 'https://tuoitre.vn/du-lich-sapa-chinh-phuc-dinh-fansipan',
        title: 'Sa Pa Lào Cai mùa mây luồn trên nóc nhà Đông Dương',
        snippet:
          'Đỉnh Fansipan và bản Cát Cát tại Sa Pa đón lượng du khách nườm nượp đến thưởng thức không khí lạnh vùng cao.',
        publishedDate: threeDaysAgo,
        dateLabel: threeDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_14',
        url: 'https://kenh14.vn/kham-pha-vinh-lan-ha-cat-ba-hai-phong',
        title: 'Vịnh Lan Hạ Cát Bà Hải Phòng chèo kayak giữa vịnh ngọc',
        snippet:
          'Cát Bà thu hút du khách nhờ các tour du thuyền ngủ đêm và trải nghiệm khám phá hang động trên Vịnh Lan Hạ.',
        publishedDate: fiveDaysAgo,
        dateLabel: fiveDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_15',
        url: 'https://vnexpress.net/du-lich-hue-di-san-co-do-ngay-thu',
        title: 'Huế cổ kính mùa thu với Đại Nội và các lăng tẩm trầm mặc',
        snippet:
          'Quần thể di tích Cố đô Huế và các trải nghiệm thưởng thức ẩm thực cung đình thu hút đông đảo du khách trong và ngoài nước.',
        publishedDate: sevenDaysAgo,
        dateLabel: sevenDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_16',
        url: 'https://thanhnien.vn/vuon-quoc-gia-phong-nha-ke-bang-quang-binh',
        title: 'Phong Nha Kẻ Bàng Quảng Bình vương quốc hang động thế giới',
        snippet:
          'Động Phong Nha và động Thiên Đường tiếp tục khẳng định vị thế điểm đến thám hiểm kỳ thú bậc nhất Việt Nam.',
        publishedDate: tenDaysAgo,
        dateLabel: tenDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_17',
        url: 'https://znews.vn/chinh-phuc-dinh-nui-ba-den-tay-ninh',
        title: 'Núi Bà Đen Tây Ninh nóc nhà Nam Bộ ngập tràn mây ngàn',
        snippet:
          'Tượng Phật Bà Tây Bổ Đà Sơn và cảnh quan hoa rực rỡ tại đỉnh núi Bà Đen trở thành điểm du lịch tâm linh và check-in hot nhất miền Nam.',
        publishedDate: twoDaysAgo,
        dateLabel: twoDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
      {
        sourceId: 'src_18',
        url: 'https://tuoitre.vn/ho-ba-be-bac-kan-vien-ngoc-xanh-dong-bac',
        title: 'Hồ Ba Bể Bắc Kạn không gian thanh bình giữa đại ngàn Đông Bắc',
        snippet:
          'Hồ Ba Bể quyến rũ du khách với mặt nước phẳng lặng như gương và trải nghiệm đi thuyền độc mộc thưởng ngoạn thiên nhiên.',
        publishedDate: fiveDaysAgo,
        dateLabel: fiveDaysAgo.toISOString().slice(0, 10),
        isRecent: true,
      },
    ];
  }

  /**
   * Quét các địa điểm discovery đang active, trích xuất ảnh thật từ bài viết nguồn nếu chưa có ảnh thật
   */
  async enrichExistingDiscoveryWithRealPhotos(): Promise<void> {
    const activePlaces = await this.prisma.discoveryPlace.findMany({
      where: { isActive: true },
      select: {
        id: true,
        placeCacheId: true,
        sources: true,
        badge: true,
        placeCache: {
          select: { name: true, formattedAddress: true },
        },
      },
    });

    for (const place of activePlaces) {
      const sourcesList = (place.sources as unknown as DiscoverySourceDto[]) || [];
      const urls = sourcesList.map((s) => s.url).filter(Boolean);
      if (place.placeCacheId) {
        await this.sourceImageExtractor.attachSourcePhotoToPlace(
          place.placeCacheId,
          urls,
          undefined,
          {
            venueName: place.placeCache?.name,
            city: place.placeCache?.formattedAddress?.split(',').slice(-2, -1)[0]?.trim(),
            activityTitle: place.badge,
          },
        );
      }
    }
  }
}
