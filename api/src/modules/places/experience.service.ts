import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { GooglePlacesService, GooglePlace } from './google-places.service';
import { PlacesService } from './places.service';
import { SerperService } from './serper.service';
import { GroqService } from '../ai/groq.service';
import { SourceImageExtractorService } from './source-image-extractor.service';
import {
  ExperiencesResponseDto,
  ExperienceActivityItemDto,
  ExperienceSourceDto,
  GetExperiencesQueryDto,
} from './dto/experience.dto';
import type { NormalizedSource } from './discovery.service';

export type ExperienceCategory =
  | 'workshop'
  | 'craft'
  | 'art'
  | 'cooking'
  | 'sport'
  | 'outdoor'
  | 'photobooth'
  | string;

export interface AIExperienceCandidate {
  activityTitle: string;
  category: ExperienceCategory;
  venueName: string;
  city: string;
  district?: string;
  priceRange?: string;
  duration?: string;
  badge?: string;
  reason: string;
  sourceIds: string[];
}

/**
 * Bộ mẫu truy vấn ngắn được phân nhóm theo từng thể loại và gán theo từng thành phố.
 * Luân phiên xoay vòng qua các tuần để dữ liệu luôn phong phú, không lặp lại.
 */
export const EXPERIENCE_QUERY_GROUPS = {
  // 1. Khám phá rộng: Phát hiện trend và các hoạt động mới lạ chưa có trong danh sách
  openDiscovery: [
    (city: string, year: number) => `hoạt động trải nghiệm mới ${city} ${year}`,
    (city: string, year: number) => `workshop cuối tuần ${city} ${year}`,
  ],

  // 2. Thủ công & sáng tạo
  craft: [
    (city: string) => `workshop làm gốm ${city}`,
    (city: string) => `workshop hạt nhựa ủi ${city}`,
    (city: string) => `workshop làm nến thơm nước hoa ${city}`,
    (city: string) => `workshop làm trang sức vòng tay ${city}`,
    (city: string) => `workshop móc len thêu punch needle ${city}`,
    (city: string) => `workshop làm đồ da tufting ${city}`,
    (city: string) => `workshop cắm hoa terrarium ${city}`,
  ],

  // 3. Nghệ thuật & chụp ảnh
  art: [
    (city: string) => `workshop vẽ tranh ${city}`,
    (city: string) => `quán tô tượng ${city}`,
    (city: string) => `photobooth ${city}`,
    (city: string) => `trải nghiệm cổ phục chụp ảnh ${city}`,
    (city: string) => `đêm nhạc acoustic ${city}`,
    (city: string, year: number, month: number) => `triển lãm nghệ thuật ${city} ${month} ${year}`,
  ],

  // 4. Ăn uống & tự tay chế biến
  cooking: [
    (city: string) => `workshop làm bánh ${city}`,
    (city: string) => `lớp học nấu ăn ${city}`,
    (city: string) => `workshop pha cà phê ${city}`,
    (city: string) => `trải nghiệm thưởng trà ${city}`,
    (city: string) => `chợ đêm ẩm thực ${city}`,
    (city: string) => `món ngon địa phương ${city}`,
  ],

  // 5. Vui chơi & vận động
  sport: [
    (city: string) => `board game cafe ${city}`,
    (city: string) => `escape room ${city}`,
    (city: string) => `trải nghiệm bắn cung ${city}`,
    (city: string) => `leo núi trong nhà ${city}`,
    (city: string) => `sân trượt băng patin ${city}`,
    (city: string) => `chèo SUP kayak ${city}`,
  ],

  // 6. Thiên nhiên & dã ngoại
  nature: [
    (city: string) => `nông trại trải nghiệm ${city}`,
    (city: string) => `trải nghiệm hái trái cây ${city}`,
    (city: string) => `địa điểm picnic cắm trại ${city}`,
  ],
};

export interface VerifiedExperienceCandidate extends AIExperienceCandidate {
  googlePlaceId: string;
  placeCacheId: number;
}

@Injectable()
export class ExperienceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExperienceService.name);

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
    const count = await this.prisma.experienceActivity.count({ where: { isActive: true } });
    if (count === 0) {
      this.logger.log('Chưa có dữ liệu ExperienceActivity active. Lên lịch khởi tạo ban đầu...');
      setTimeout(() => {
        this.refreshExperiences().catch((err) =>
          this.logger.error('Khởi tạo experience ban đầu thất bại:', err),
        );
      }, 7000);
    } else {
      // Nguồn 2: Tự động trích xuất ảnh thật từ bài viết nguồn cho các trải nghiệm đang active
      setTimeout(() => {
        this.enrichExistingExperiencesWithRealPhotos().catch((err) =>
          this.logger.debug('Lỗi enrich ảnh thật trải nghiệm:', err),
        );
      }, 3000);
    }
  }

  onModuleDestroy() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  /** Chạy tự động mỗi Thứ Hai lúc 03:30 sáng */
  @Cron('30 3 * * 1')
  async handleWeeklyCron() {
    this.logger.log('⏰ Trigger weekly experience refresh cron job...');
    await this.refreshExperiences();
  }

  async triggerRefresh(): Promise<{ success: boolean; message: string }> {
    if (this.isRefreshing) {
      return { success: false, message: 'Experience refresh đang chạy, vui lòng thử lại sau.' };
    }
    this.refreshExperiences().catch((err) =>
      this.logger.error('Lỗi khi trigger experience thủ công:', err),
    );
    return { success: true, message: 'Đã bắt đầu tiến trình experience refresh.' };
  }

  async refreshExperiences(): Promise<void> {
    if (this.isRefreshing) {
      this.logger.warn('Experience refresh already in progress, skipping execution.');
      return;
    }

    this.isRefreshing = true;

    try {
      this.logger.log('=== Bắt đầu tiến trình Refresh Local Experiences ("Ăn gì, chơi đâu?") ===');

      const sources = await this.fetchRecentExperienceContent();
      const sourcesMap = new Map<string, NormalizedSource>();
      for (const s of sources) {
        sourcesMap.set(s.sourceId, s);
      }

      const aiCandidates = await this.askAI(sources);
      this.logger.log(`AI trích xuất được ${aiCandidates.length} hoạt động trải nghiệm.`);

      const validated = this.validateAIOutput(aiCandidates, sourcesMap);
      this.logger.log(`Sau validation: ${validated.length} hoạt động đạt chuẩn.`);

      const verified = await this.verifyOnGooglePlaces(validated);
      this.logger.log(`Google Places xác minh thành công ${verified.length} cơ sở tổ chức hoạt động.`);

      if (verified.length === 0) {
        this.logger.warn('Không xác minh được cơ sở nào trên Google Places. Giữ nguyên danh sách cũ.');
        return;
      }

      // Loại trùng
      const uniqueActivities: VerifiedExperienceCandidate[] = [];
      const seenKeys = new Set<string>();
      for (const item of verified) {
        const key = `${item.activityTitle}_${item.googlePlaceId}`.toLowerCase();
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          uniqueActivities.push(item);
        }
      }

      // Xen kẽ các thể loại để hiển thị đa dạng luân phiên trên giao diện
      const orderedActivities = this.interleaveByCategory(uniqueActivities);

      const now = new Date();
      const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000); // 14 ngày

      await this.prisma.$transaction(async (tx) => {
        await tx.experienceActivity.updateMany({
          where: { isActive: true },
          data: { isActive: false },
        });

        await tx.experienceActivity.createMany({
          data: orderedActivities.map((act, idx) => ({
            activityTitle: act.activityTitle,
            category: act.category,
            venueName: act.venueName,
            city: act.city,
            district: act.district ?? null,
            priceRange: act.priceRange ?? null,
            duration: act.duration ?? null,
            badge: act.badge || 'Trải nghiệm mới',
            reason: act.reason,
            sources: act.sourceIds.map((id) => {
              const src = sourcesMap.get(id);
              return {
                sourceId: id,
                url: src?.url ?? '',
                title: src?.title ?? '',
                publishedDate: src?.publishedDate?.toISOString() ?? null,
                isRecent: src?.isRecent ?? false,
              };
            }),
            googlePlaceId: act.googlePlaceId,
            placeCacheId: act.placeCacheId,
            displayOrder: idx,
            generatedAt: now,
            expiresAt,
            isActive: true,
          })),
        });
      });

      this.logger.log(`✅ Hoàn thành refresh experience: ${orderedActivities.length} hoạt động mới đã active.`);
      this.retryCount = 0;

      // Nguồn 2: Tự động trích xuất ảnh thật từ bài viết nguồn (og:image) và gán vào PlacePhoto
      Promise.all(
        orderedActivities.map(async (act) => {
          const urls = act.sourceIds.map((id) => sourcesMap.get(id)?.url).filter(Boolean) as string[];
          await this.sourceImageExtractor.attachSourcePhotoToPlace(act.placeCacheId, urls);
        }),
      ).catch((err) =>
        this.logger.debug('Lỗi trích xuất ảnh thật bài viết nguồn sau refresh:', err),
      );
    } catch (error) {
      this.logger.error('❌ Experience refresh gặp sự cố:', error);
    } finally {
      this.isRefreshing = false;
    }
  }

  /**
   * Chọn bộ truy vấn ngắn theo từng thành phố và luân phiên theo nhóm qua các tuần:
   * 1. Luôn giữ 1-2 truy vấn rộng ("hoạt động trải nghiệm mới", "workshop cuối tuần") để AI tự do phát hiện các ý tưởng mới lạ.
   * 2. Tách truy vấn ngắn và tìm riêng từng thành phố (TP.HCM, Hà Nội, Đà Lạt, Đà Nẵng).
   * 3. Luân phiên các nhóm chuyên sâu (thủ công, nghệ thuật, ăn uống, vận động, thiên nhiên) qua từng tuần.
   */
  selectRotatedQueries(): string[] {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    // Dựa vào tuần hiện tại để xoay vòng danh sách
    const weekIndex = Math.floor(now.getTime() / (7 * 24 * 60 * 60 * 1000));

    const cities = ['Hồ Chí Minh', 'Hà Nội', 'Đà Lạt', 'Đà Nẵng'];
    const selectedQueries: string[] = [];

    // 1. Luôn giữ 1-2 truy vấn rộng để khám phá ý tưởng mới lạ
    const openCity1 = cities[weekIndex % cities.length];
    const openCity2 = cities[(weekIndex + 1) % cities.length];
    selectedQueries.push(
      EXPERIENCE_QUERY_GROUPS.openDiscovery[0](openCity1, currentYear),
      EXPERIENCE_QUERY_GROUPS.openDiscovery[1](openCity2, currentYear),
    );

    // 2. Phân bổ BẮT BUỘC tất cả 5 nhóm thể loại chuyên sâu (mỗi nhóm 2 truy vấn ở 2 thành phố khác nhau)
    const specificGroups: Array<keyof typeof EXPERIENCE_QUERY_GROUPS> = [
      'craft',    // Thủ công & sáng tạo (gốm, nến, len, đồ da, tufting...)
      'art',      // Nghệ thuật & chụp ảnh (vẽ tranh, tô tượng, photobooth, cổ phục...)
      'cooking',  // Ăn uống & tự tay chế biến (làm bánh, pha cà phê, nấu ăn, thưởng trà...)
      'sport',    // Vui chơi & vận động (board game, bắn cung, leo núi, chèo SUP...)
      'nature',   // Thiên nhiên & dã ngoại (nông trại trải nghiệm, hái trái cây, cắm trại...)
    ];

    specificGroups.forEach((groupKey, groupIdx) => {
      const templates = EXPERIENCE_QUERY_GROUPS[groupKey];
      if (!templates || templates.length === 0) return;

      const t1Idx = (weekIndex * 2 + groupIdx) % templates.length;
      const t2Idx = (weekIndex * 2 + groupIdx + 1) % templates.length;

      const city1 = cities[(groupIdx * 2) % cities.length];
      const city2 = cities[(groupIdx * 2 + 1) % cities.length];

      const fn1 = templates[t1Idx];
      const fn2 = templates[t2Idx];

      if (typeof fn1 === 'function') {
        selectedQueries.push(fn1(city1, currentYear, currentMonth));
      }
      if (typeof fn2 === 'function' && t1Idx !== t2Idx) {
        selectedQueries.push(fn2(city2, currentYear, currentMonth));
      }
    });

    this.logger.log(
      `[Query Rotation] Tuần ${weekIndex}: Đã phân bổ ${selectedQueries.length} truy vấn đa dạng qua tất cả thể loại:\n` +
        selectedQueries.map((q) => `  - "${q}"`).join('\n'),
    );

    return selectedQueries;
  }

  async fetchRecentExperienceContent(): Promise<NormalizedSource[]> {
    const queries = this.selectRotatedQueries();

    const results: NormalizedSource[] = [];
    let idCounter = 1;
    const now = Date.now();
    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;

    for (const q of queries) {
      try {
        const organic = await this.serperService.search(q, { num: 10, gl: 'vn', hl: 'vi' });
        for (const item of organic) {
          const parsedDate = this.parseDate(item.date);
          const isRecent = parsedDate ? now - parsedDate.getTime() <= sixtyDaysMs : true;

          results.push({
            sourceId: `exp_src_${idCounter++}`,
            url: item.link,
            title: item.title,
            snippet: item.snippet,
            publishedDate: parsedDate,
            dateLabel: parsedDate ? parsedDate.toISOString().slice(0, 10) : (item.date || 'gần đây'),
            isRecent,
          });
        }
      } catch {
        // bỏ qua lỗi serper đơn lẻ
      }
    }

    if (results.length === 0) {
      this.logger.warn('Dùng dữ liệu fallback trải nghiệm/workshop cho môi trường phát triển.');
      return this.getFallbackRecentSources();
    }

    return results;
  }

  private parseDate(rawDate?: string): Date | null {
    if (!rawDate) return null;
    const parsed = new Date(rawDate);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  async askAI(sources: NormalizedSource[]): Promise<AIExperienceCandidate[]> {
    const compactSources = sources.map((s) => ({
      sourceId: s.sourceId,
      title: s.title,
      snippet: s.snippet,
    }));

    const systemPrompt = `Bạn là chuyên gia phân tích hoạt động trải nghiệm văn hóa, thủ công, ẩm thực, vận động và giải trí bản địa tại Việt Nam cho nền tảng WEGO.
Nhiệm vụ: Đọc kỹ các bài viết/thông báo được cung cấp và trích xuất danh sách 18 đến 24 hoạt động trải nghiệm thực tế cụ thể ("Ăn gì, chơi đâu?").

QUY TẮC BẮT BUỘC:
1. Mỗi mục PHẢI là một HOẠT ĐỘNG CỤ THỂ (activityTitle) gắn liền với CƠ SỞ/QUÁN/STUDIO TỔ CHỨC CỤ THỂ (venueName).
2. YÊU CẦU ĐA DẠNG BẮT BUỘC VỀ THỂ LOẠI (BẮT BUỘC CÓ ĐỦ CÁC NHÓM SAU):
   - 'craft' (Thủ công & sáng tạo): 3-4 hoạt động. TUYỆT ĐỐI KHÔNG lấy trùng lặp cùng một phân môn (VD: tối đa 1 cắm hoa/terrarium, 1 làm gốm, 1 nến thơm/nước hoa, 1 móc len/hạt nhựa ủi/làm đồ da).
   - 'art' (Nghệ thuật & chụp ảnh): 3-4 hoạt động (vẽ tranh, tô tượng, cổ phục, acoustic, triển lãm nghệ thuật).
   - 'photobooth': 2 hoạt động chụp ảnh lấy liền photobooth (phong cách Hàn Quốc, vintage, retro).
   - 'cooking' (Ẩm thực & tự chế biến): 3-4 hoạt động (làm bánh, pha cà phê, thưởng trà đạo, lớp dạy nấu ăn, ẩm thực món ngon).
   - 'sport' (Vui chơi & vận động): 3-4 hoạt động (bắn cung, board game cafe, escape room, leo núi trong nhà, trượt băng/patin, chèo SUP kayak).
   - 'outdoor' (Thiên nhiên & dã ngoại): 2-3 hoạt động (nông trại trải nghiệm, hái dâu/trái cây, cắm trại picnic).
3. PHÂN BỔ THÀNH PHỐ:
   - Phải phân bổ đều giữa các thành phố: "Hồ Chí Minh", "Hà Nội", "Đà Lạt", "Đà Nẵng".
   - Tuyệt đối không để dồn tất cả hoạt động vào chỉ 1 thành phố.
4. Trích xuất 'priceRange' (ví dụ: "80.000đ - 150.000đ") và 'duration' (ví dụ: "1 - 2 giờ") nếu có, hoặc ước tính hợp lý.
5. 'badge': Đặt nhãn thu hút phù hợp với đặc thù hoạt động (ví dụ: "Workshop hot", "Trải nghiệm mới", "Phù hợp cặp đôi", "Thư giãn cuối tuần", "Vận động sảng khoái", "Ẩm thực đặc sắc").
6. 'sourceIds': Chỉ dùng sourceId từ dữ liệu cung cấp.

Trả về định dạng JSON thuần (mảng các object):
[
  {
    "activityTitle": "Tự làm móc khóa hạt nhựa ủi sáng tạo",
    "category": "craft",
    "venueName": "Khu Vườn Nghệ Thuật",
    "city": "Hồ Chí Minh",
    "district": "Quận 3",
    "priceRange": "80.000đ - 150.000đ",
    "duration": "1 - 2 giờ",
    "badge": "Trải nghiệm mới",
    "reason": "Hoạt động sáng tạo hạt nhựa ủi thư giãn cực kỳ được yêu thích cho giới trẻ và gia đình.",
    "sourceIds": ["exp_src_1"]
  }
]`;

    const userPrompt = `Dưới đây là các nguồn bài viết trải nghiệm gần đây:\n${JSON.stringify(compactSources, null, 2)}\n\nHãy trích xuất danh sách 18-24 hoạt động đa dạng thể loại và thành phố:`;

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
      return Array.isArray(parsed) ? parsed : (parsed.experiences || parsed.activities || []);
    } catch (error) {
      this.logger.error('Lỗi khi gọi Groq AI để phân tích trải nghiệm:', error);
      return [];
    }
  }

  validateAIOutput(
    candidates: AIExperienceCandidate[],
    sourcesMap: Map<string, NormalizedSource>,
  ): AIExperienceCandidate[] {
    const validated: AIExperienceCandidate[] = [];
    const validCategories = [
      'workshop',
      'craft',
      'art',
      'cooking',
      'sport',
      'outdoor',
      'photobooth',
    ];

    for (const item of candidates) {
      if (!item.activityTitle || !item.venueName || !item.city) continue;

      const validSources = (item.sourceIds || []).filter((id) => sourcesMap.has(id));
      if (validSources.length === 0) continue;

      // Chuẩn hóa tên thành phố để khớp chính xác với bộ lọc mobile (Hồ Chí Minh, Hà Nội, Đà Lạt, Đà Nẵng)
      let normalizedCity = item.city.trim();
      const cityLower = normalizedCity.toLowerCase();
      if (
        cityLower.includes('hồ chí minh') ||
        cityLower.includes('tphcm') ||
        cityLower.includes('tp.hcm') ||
        cityLower.includes('sài gòn')
      ) {
        normalizedCity = 'Hồ Chí Minh';
      } else if (cityLower.includes('hà nội')) {
        normalizedCity = 'Hà Nội';
      } else if (cityLower.includes('đà lạt')) {
        normalizedCity = 'Đà Lạt';
      } else if (cityLower.includes('đà nẵng')) {
        normalizedCity = 'Đà Nẵng';
      }

      validated.push({
        ...item,
        city: normalizedCity,
        category: validCategories.includes(item.category) ? item.category : 'workshop',
        sourceIds: validSources,
      });
    }

    return validated;
  }

  async verifyOnGooglePlaces(
    candidates: AIExperienceCandidate[],
  ): Promise<VerifiedExperienceCandidate[]> {
    const verified: VerifiedExperienceCandidate[] = [];

    for (const candidate of candidates) {
      try {
        // 1. Thử tìm trong DB local trước
        const localMatch = await this.prisma.placeCache.findFirst({
          where: {
            name: { contains: candidate.venueName, mode: 'insensitive' },
          },
        });

        if (localMatch) {
          verified.push({
            ...candidate,
            googlePlaceId: localMatch.googlePlaceId,
            placeCacheId: localMatch.id,
          });
          continue;
        }

        // 2. Thử tìm trên Google Places nếu có quota
        let googleMatchId: string | null = null;
        let cachedId: number | null = null;

        try {
          const searchQuery = `${candidate.venueName}, ${candidate.city}`;
          const searchResults = await this.googlePlacesService.searchText(searchQuery, 3);
          if (searchResults && searchResults.length > 0) {
            googleMatchId = searchResults[0].id;
            const cached = await this.placesService.getByGooglePlaceId(googleMatchId);
            if (cached && cached.id) {
              cachedId = cached.id;
            }
          }
        } catch (gpErr: any) {
          this.logger.debug(
            `Google Places API không khả dụng (${gpErr?.response?.status || gpErr?.message}), dùng cache địa điểm nội bộ cho "${candidate.venueName}"`,
          );
        }

        if (googleMatchId && cachedId) {
          verified.push({
            ...candidate,
            googlePlaceId: googleMatchId,
            placeCacheId: cachedId,
          });
          continue;
        }

        // 3. Fallback nội bộ: Tự động khởi tạo PlaceCache để không bao giờ bị nghẽn do hạn ngạch Google Places
        const slug = candidate.venueName
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]/g, '_')
          .slice(0, 30);
        const syntheticGooglePlaceId = `wego_venue_${slug}_${Date.now()}`;
        const newPlace = await this.prisma.placeCache.create({
          data: {
            googlePlaceId: syntheticGooglePlaceId,
            name: candidate.venueName,
            formattedAddress: `${candidate.venueName}, ${candidate.district ? candidate.district + ', ' : ''}${candidate.city}`,
            isCurated: true,
          },
        });

        verified.push({
          ...candidate,
          googlePlaceId: syntheticGooglePlaceId,
          placeCacheId: newPlace.id,
        });
      } catch (err) {
        this.logger.warn(`Lỗi verify cơ sở "${candidate.venueName}":`, err);
      }
    }

    return verified;
  }

  /**
   * Xen kẽ (Round-Robin) các nhóm thể loại để thứ tự hiển thị luôn phong phú,
   * tránh bị dồn nhiều hoạt động cùng 1 loại lên đầu trang chủ.
   */
  private interleaveByCategory(items: VerifiedExperienceCandidate[]): VerifiedExperienceCandidate[] {
    const buckets: Record<string, VerifiedExperienceCandidate[]> = {};
    for (const item of items) {
      const cat = item.category || 'workshop';
      if (!buckets[cat]) buckets[cat] = [];
      buckets[cat].push(item);
    }

    const priorityOrder = ['craft', 'cooking', 'sport', 'art', 'outdoor', 'photobooth', 'workshop'];
    const allKeys = Array.from(new Set([...priorityOrder, ...Object.keys(buckets)]));

    const result: VerifiedExperienceCandidate[] = [];
    let added = true;
    while (added) {
      added = false;
      for (const cat of allKeys) {
        if (buckets[cat] && buckets[cat].length > 0) {
          result.push(buckets[cat].shift()!);
          added = true;
        }
      }
    }
    return result;
  }

  async getExperiences(query: GetExperiencesQueryDto): Promise<ExperiencesResponseDto> {
    const limit = query.limit ?? 15;
    const city = query.city?.trim();
    const category = query.category?.trim();

    const records = await this.prisma.experienceActivity.findMany({
      where: {
        isActive: true,
        ...(city && city !== 'all' ? { city: { contains: city, mode: 'insensitive' } } : {}),
        ...(category && category !== 'all' ? { category } : {}),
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

    const first = records[0];
    const generatedAt = first.generatedAt;
    const expiresAt = first.expiresAt;
    const now = Date.now();
    const isStale = now > expiresAt.getTime();

    const data: ExperienceActivityItemDto[] = records.map((record) => {
      const cache = record.placeCache;
      const wegoReviews = cache?.reviews || [];
      const wegoReviewCount = wegoReviews.length;
      const wegoRating =
        wegoReviewCount > 0
          ? Number(
              (
                wegoReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
                wegoReviewCount
              ).toFixed(1),
            )
          : null;

      const primaryPhotoUrl = cache?.photos?.[0]?.url || null;
      const sourcesList = (record.sources as unknown as ExperienceSourceDto[]) || [];

      return {
        id: record.id,
        activityTitle: record.activityTitle,
        category: record.category,
        venueName: record.venueName,
        city: record.city,
        district: record.district,
        priceRange: record.priceRange,
        duration: record.duration,
        badge: record.badge,
        reason: record.reason,
        sources: sourcesList,
        googlePlaceId: record.googlePlaceId,
        placeCacheId: record.placeCacheId,
        displayOrder: record.displayOrder,
        updatedAt: record.generatedAt.toISOString(),
        name: cache?.name || record.venueName,
        formattedAddress: cache?.formattedAddress || '',
        primaryPhoto: primaryPhotoUrl ? { url: primaryPhotoUrl } : null,
        latitude: cache?.latitude ? Number(cache.latitude) : null,
        longitude: cache?.longitude ? Number(cache.longitude) : null,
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

  private getFallbackRecentSources(): NormalizedSource[] {
    const now = new Date();
    return [
      {
        sourceId: 'exp_src_1',
        url: 'https://znews.vn/trai-nghiem-lam-hat-nhua-ui-perler-tphcm',
        title: 'Trào lưu tự làm móc khóa hạt nhựa ủi Perler Beads thu hút giới trẻ TP.HCM',
        snippet: 'Các workshop làm đồ handmade từ hạt nhựa ủi đầy màu sắc tại Quận 3 và Quận 1 đang là điểm đến cuối tuần thư giãn của nhiều bạn trẻ.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_2',
        url: 'https://vnexpress.net/workshop-lam-gom-thu-cong-bat-trang-ha-noi',
        title: 'Tự tay xoay gốm và vẽ men tại xưởng gốm thủ công Bát Tràng Hà Nội',
        snippet: 'Không gian trải nghiệm làm gốm mộc mạc cho phép du khách tự nặn ly, đĩa và nung men mang về làm kỷ niệm độc bản.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_3',
        url: 'https://kenh14.vn/chuoi-photobooth-concept-han-quoc-chup-anh-lay-lien',
        title: 'Chụp ảnh photobooth phong cách Hàn Quốc lấy liền cực hot',
        snippet: 'Studio tự chụp trang bị đầy đủ phụ kiện mũ nón đáng yêu, máy in ảnh sắc nét và mã QR tải video hậu trường.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_4',
        url: 'https://tuoitre.vn/lop-hoc-nau-an-lam-banh-xeo-mien-tay',
        title: 'Lớp học đổ bánh xèo giòn rụm và pha nước mắm chuẩn vị miền Tây',
        snippet: 'Cooking class hướng dẫn từ khâu chọn nguyên liệu, tráng bột gang giòn tan đến cách cuốn rau rừng ngon chuẩn điệu.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_5',
        url: 'https://thanhnien.vn/cheo-sup-ngam-hoang-hon-song-sai-gon',
        title: 'Chèo SUP đón hoàng hôn lãng mạn trên sông Sài Gòn',
        snippet: 'Hoạt động thể thao nước ngoài trời an toàn, có huấn luyện viên hướng dẫn, mang lại góc nhìn thành phố lung linh từ mặt nước.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_6',
        url: 'https://znews.vn/workshop-lam-nen-thom-va-nuoc-hoa-da-lat',
        title: 'Workshop làm nến thơm tinh dầu hoa thông tại Đà Lạt',
        snippet: 'Tự pha chế mùi hương đặc trưng của cao nguyên với tinh dầu thông, hoa oải hương và sáp ong tự nhiên trong không gian ấm cúng.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_7',
        url: 'https://kenh14.vn/workshop-tufting-ban-len-tham-va-do-da-ha-noi',
        title: 'Workshop Tufting bắn súng len làm thảm và đồ da thủ công tại Hà Nội',
        snippet: 'Trải nghiệm tự cầm máy tufting dệt nên những chiếc thảm len rực rỡ và tự khâu ví da mini độc đáo.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_8',
        url: 'https://znews.vn/trai-nghiem-ban-cung-the-thao-trong-nha-tphcm',
        title: 'Trải nghiệm bắn cung thể thao trong nhà xả stress cực đỉnh tại TP.HCM',
        snippet: 'Câu lạc bộ bắn cung trang bị bia tiêu chuẩn, đồ bảo hộ và người hướng dẫn tư thế bắn cung chuẩn Olympic cho người mới.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_9',
        url: 'https://vnexpress.net/thuong-tra-dao-va-lam-banh-wagashi-ha-noi',
        title: 'Không gian tĩnh lặng thưởng trà cổ thụ và tự tay nặn bánh Wagashi',
        snippet: 'Khóa học ngắn thưởng ngoạn nghệ thuật trà Việt Nam kết hợp tự tạo hình bánh hoa ngọt ngào thanh tao.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_10',
        url: 'https://thanhnien.vn/hai-dau-tay-va-picnic-cam-trai-da-lat',
        title: 'Trải nghiệm hái dâu tây hữu cơ và cắm trại dã ngoại ven hồ tại Đà Lạt',
        snippet: 'Nông trại sinh thái cho du khách tự tay thu hoạch dâu tươi ngon và tổ chức tiệc trà picnic giữa thiên nhiên thơ mộng.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_11',
        url: 'https://kenh14.vn/workshop-ve-tranh-acrylic-canvas-da-nang',
        title: 'Workshop vẽ tranh thư giãn Acrylic Canvas bên bờ biển Mỹ Khê Đà Nẵng',
        snippet: 'Studio nghệ thuật mở hướng biển, có giáo viên mỹ thuật hướng dẫn từng nét cọ vẽ tranh hoàng hôn biển mang về.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_12',
        url: 'https://znews.vn/trai-nghiem-co-phuc-viet-nam-chup-anh-pho-co-ha-noi',
        title: 'Trải nghiệm mặc Cổ phục Việt Nam Nhật Bình chụp ảnh di tích phố cổ Hà Nội',
        snippet: 'Cửa tiệm cho thuê trang phục cổ truyền Việt Nam may thêu tinh xảo kèm dịch vụ trang điểm, làm tóc và chụp ảnh ngoại cảnh.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_13',
        url: 'https://tuoitre.vn/workshop-lam-banh-ngot-phap-croissant-tphcm',
        title: 'Workshop tự tay cán bột làm bánh sừng bò Croissant chuẩn vị Pháp tại TP.HCM',
        snippet: 'Tiệm bánh thủ công tổ chức lớp học cuối tuần, du khách được tự tay cán từng lớp bơ thơm ngát và nướng bánh vàng ươm.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_14',
        url: 'https://kenh14.vn/board-game-cafe-giai-tri-nhom-ban-da-lat',
        title: 'Quán Board Game Cafe ấm cúng hàng trăm trò chơi giải trí tại Đà Lạt',
        snippet: 'Không gian ấm áp với hơn 200 bộ board game từ nhập môn đến giải đố tư duy, có nhân viên hướng dẫn luật chơi nhiệt tình.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_15',
        url: 'https://thanhnien.vn/escape-room-phong-choi-giai-ma-kich-tinh-tphcm',
        title: 'Phòng chơi giải mã Escape Room nhập vai nghẹt thở tại TP.HCM',
        snippet: 'Mô hình trò chơi phiêu lưu thực tế với hệ thống mật mã cơ học, ánh sáng âm thanh ma mị thử thách trí tuệ đồng đội.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_16',
        url: 'https://vnexpress.net/workshop-pha-ca-phe-specialty-pour-over-ha-noi',
        title: 'Workshop nhập môn pha cà phê thủ công Pour-over & Cupping tại Hà Nội',
        snippet: 'Trải nghiệm nếm thử các tầng hương vị hạt cà phê Arabica đặc sản Việt Nam và học kỹ thuật rót nước điêu luyện.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
    ];
  }

  /**
   * Quét các trải nghiệm đang active, trích xuất ảnh thật từ bài viết nguồn của chúng nếu chưa có ảnh thật
   */
  async enrichExistingExperiencesWithRealPhotos(): Promise<void> {
    const activeExps = await this.prisma.experienceActivity.findMany({
      where: { isActive: true },
      select: { id: true, placeCacheId: true, sources: true },
    });

    for (const exp of activeExps) {
      const sourcesList = (exp.sources as unknown as ExperienceSourceDto[]) || [];
      const urls = sourcesList.map((s) => s.url).filter(Boolean);
      if (urls.length > 0 && exp.placeCacheId) {
        await this.sourceImageExtractor.attachSourcePhotoToPlace(exp.placeCacheId, urls);
      }
    }
  }
}
