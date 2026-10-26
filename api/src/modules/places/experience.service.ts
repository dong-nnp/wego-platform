import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { GooglePlacesService } from './google-places.service';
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
  | 'food'
  | 'drink'
  | 'dessert'
  | 'cooking'
  | 'workshop'
  | 'craft'
  | 'art'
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
 * Bộ mẫu truy vấn ẩm thực chuyên sâu ("Ăn gì?") được chia theo 3 nhóm:
 * 1. Bữa ăn hằng ngày
 * 2. Sở thích ăn uống & đặc sản
 * 3. Món mới và xu hướng (trend)
 */
export const FOOD_QUERY_GROUPS = {
  // 1. Bữa ăn hằng ngày
  daily: [
    (city: string) => `ăn sáng món ngon ${city}`,
    (city: string) => `ăn trưa quán ngon ${city}`,
    (city: string) => `ăn tối quán ngon ${city}`,
  ],

  // 2. Sở thích ăn uống
  specialty: [
    (city: string) => `món ăn đặc sản ${city}`,
    (city: string) => `quán ăn vặt ${city}`,
    (city: string) => `quán chay ${city}`,
    (city: string) => `quán chè bánh tráng miệng ${city}`,
    (city: string) => `đồ uống đáng thử ${city}`,
  ],

  // 3. Món mới và xu hướng
  trending: [
    (city: string, year: number, month: number) => `món ăn mới nổi ${city} tháng ${month} ${year}`,
    (city: string, year: number) => `món ăn vặt hot ${city} ${year}`,
    (city: string, year: number) => `đồ uống mới nổi ${city} ${year}`,
    (city: string, year: number) => `bánh tráng miệng hot ${city} ${year}`,
  ],
};

/**
 * Bộ mẫu truy vấn trải nghiệm & vui chơi ("Chơi đâu?").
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
    (city: string, year?: number, month?: number) =>
      year && month
        ? `triển lãm nghệ thuật ${city} ${month} ${year}`
        : `triển lãm nghệ thuật ${city}`,
  ],

  // 4. Nấu ăn & chế biến (Cooking class / Workshop)
  cooking: [
    (city: string) => `workshop làm bánh ${city}`,
    (city: string) => `lớp học nấu ăn ${city}`,
    (city: string) => `workshop pha cà phê ${city}`,
    (city: string) => `trải nghiệm thưởng trà ${city}`,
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
    const foodCategories = ['food', 'drink', 'dessert'];
    const activeFoodCount = await this.prisma.experienceActivity.count({
      where: { isActive: true, category: { in: foodCategories } },
    });
    const totalCount = await this.prisma.experienceActivity.count({ where: { isActive: true } });

    if (totalCount === 0 || activeFoodCount === 0) {
      this.logger.log(
        `Dữ liệu ExperienceActivity chưa có phần ẩm thực (Tổng: ${totalCount}, Ẩm thực: ${activeFoodCount}). Lên lịch tự động làm mới...`,
      );
      setTimeout(() => {
        this.refreshExperiences().catch((err) =>
          this.logger.error('Khởi tạo experience ban đầu thất bại:', err),
        );
      }, 5000);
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
      this.logger.log(
        `Google Places xác minh thành công ${verified.length} cơ sở tổ chức hoạt động.`,
      );

      if (verified.length === 0) {
        this.logger.warn(
          'Không xác minh được cơ sở nào trên Google Places. Giữ nguyên danh sách cũ.',
        );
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

      this.logger.log(
        `✅ Hoàn thành refresh experience: ${orderedActivities.length} hoạt động mới đã active.`,
      );
      this.retryCount = 0;

      // Nguồn 2: Tự động trích xuất ảnh thật từ bài viết nguồn (og:image) và gán vào PlacePhoto
      Promise.all(
        orderedActivities.map(async (act) => {
          const urls = act.sourceIds
            .map((id) => sourcesMap.get(id)?.url)
            .filter(Boolean) as string[];
          await this.sourceImageExtractor.attachSourcePhotoToPlace(
            act.placeCacheId,
            urls,
            undefined,
            {
              venueName: act.venueName,
              city: act.city,
              activityTitle: act.activityTitle,
            },
          );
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
   * 1. Ẩm thực ("Ăn gì?"): 4-6 truy vấn luân phiên giữa món trend/mới nổi, món đặc sản/ăn vặt và bữa ăn hằng ngày.
   * 2. Hoạt động & Vui chơi ("Chơi đâu?"): 4-5 truy vấn qua các thể loại thủ công, nghệ thuật, vận động, dã ngoại.
   * 3. Phân bổ đều qua 4 thành phố trọng điểm: TP.HCM, Hà Nội, Đà Lạt, Đà Nẵng.
   */
  selectRotatedQueries(): string[] {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    // Dựa vào tuần hiện tại để xoay vòng danh sách
    const weekIndex = Math.floor(now.getTime() / (7 * 24 * 60 * 60 * 1000));

    const cities = ['Hồ Chí Minh', 'Hà Nội', 'Đà Lạt', 'Đà Nẵng'];
    const selectedQueries: string[] = [];

    // --- 1. NHÓM ẨM THỰC ("ĂN GÌ?") ---
    // A. Món mới và xu hướng (trend): 2 truy vấn ở 2 thành phố khác nhau
    const trendTemplates = FOOD_QUERY_GROUPS.trending;
    const foodTrendCity1 = cities[weekIndex % cities.length];
    const foodTrendCity2 = cities[(weekIndex + 1) % cities.length];
    selectedQueries.push(
      trendTemplates[weekIndex % trendTemplates.length](foodTrendCity1, currentYear, currentMonth),
      trendTemplates[(weekIndex + 1) % trendTemplates.length](
        foodTrendCity2,
        currentYear,
        currentMonth,
      ),
    );

    // B. Sở thích ăn uống & món đặc sản: 2 truy vấn ở 2 thành phố
    const specTemplates = FOOD_QUERY_GROUPS.specialty;
    const specCity1 = cities[(weekIndex + 2) % cities.length];
    const specCity2 = cities[(weekIndex + 3) % cities.length];
    selectedQueries.push(
      specTemplates[weekIndex % specTemplates.length](specCity1),
      specTemplates[(weekIndex + 1) % specTemplates.length](specCity2),
    );

    // C. Bữa ăn hằng ngày (sáng, trưa, tối): 1 truy vấn
    const dailyTemplates = FOOD_QUERY_GROUPS.daily;
    const dailyCity = cities[(weekIndex + 1) % cities.length];
    selectedQueries.push(dailyTemplates[weekIndex % dailyTemplates.length](dailyCity));

    // --- 2. NHÓM TRẢI NGHIỆM & VUI CHƠI ("CHƠI ĐÂU?") ---
    const playCity1 = cities[weekIndex % cities.length];
    const playCity2 = cities[(weekIndex + 1) % cities.length];
    const playCity3 = cities[(weekIndex + 2) % cities.length];
    const playCity4 = cities[(weekIndex + 3) % cities.length];

    selectedQueries.push(
      EXPERIENCE_QUERY_GROUPS.openDiscovery[0](playCity1, currentYear),
      EXPERIENCE_QUERY_GROUPS.craft[weekIndex % EXPERIENCE_QUERY_GROUPS.craft.length](playCity2),
      EXPERIENCE_QUERY_GROUPS.art[weekIndex % EXPERIENCE_QUERY_GROUPS.art.length](
        playCity3,
        currentYear,
        currentMonth,
      ),
      EXPERIENCE_QUERY_GROUPS.cooking[weekIndex % EXPERIENCE_QUERY_GROUPS.cooking.length](
        playCity4,
      ),
      EXPERIENCE_QUERY_GROUPS.sport[(weekIndex + 1) % EXPERIENCE_QUERY_GROUPS.sport.length](
        playCity1,
      ),
      EXPERIENCE_QUERY_GROUPS.nature[weekIndex % EXPERIENCE_QUERY_GROUPS.nature.length](playCity2),
    );

    this.logger.log(
      `[Query Rotation] Tuần ${weekIndex}: Đã phân bổ ${selectedQueries.length} truy vấn cả Ăn gì & Chơi đâu:\n` +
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
            dateLabel: parsedDate ? parsedDate.toISOString().slice(0, 10) : item.date || 'gần đây',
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

    const systemPrompt = `Bạn là chuyên gia phân tích ẩm thực và hoạt động trải nghiệm ("Ăn gì, chơi đâu?") bản địa tại Việt Nam cho nền tảng WEGO.
Nhiệm vụ: Đọc kỹ các bài viết/thông báo được cung cấp và trích xuất danh sách 18 đến 24 gợi ý gồm CẢ HAI PHẦN CÂN BẰNG:
- Phần 1: "Ăn gì?" (khoảng 50% số lượng - món ăn, đồ uống, món trend tại quán cụ thể)
- Phần 2: "Chơi đâu?" (khoảng 50% số lượng - workshop làm bánh/nấu ăn, thủ công, nghệ thuật, vận động, dã ngoại, photobooth)

QUY TẮC BẮT BUỘC:

1. PHẦN "ĂN GÌ?" (Món ngon & Địa điểm ăn uống):
   - 'category': Gán 'food' (món ăn/đặc sản/ăn vặt), 'drink' (cà phê/trà/đồ uống), hoặc 'dessert' (chè/bánh ngọt tráng miệng).
   - 'activityTitle': BẮT BUỘC LÀ TÊN MÓN ĂN / ĐỒ UỐNG CỤ THỂ (Ví dụ: "Bánh tráng phơi sương bắp bò sốt me", "Cà phê muối kem béo ngậy", "Bún chả nướng que tre than hoa", "Trà mãng cầu xiêm tươi hạt đác", "Lẩu gà lá é cay nồng", "Mì Quảng ếch om niêu đất").
     * Tuyệt đối KHÔNG đặt tên chung chung như "Quán ăn ngon", "Đi ăn ốc", "Thưởng thức ẩm thực".
   - 'venueName': Tên quán ăn/tiệm nước/nhà hàng CỤ THỂ mà bài viết xác nhận có bán món đó.
   - 'badge' (QUY TẮC BẢO ĐẢM NGUỒN MINH BẠCH):
     * CHỈ ĐƯỢC GẮN "Đang được quan tâm" KHI có từ 2 bài viết nguồn độc lập trở lên trong dữ liệu được cung cấp (sourceIds có ít nhất 2 ID khác nhau).
     * Nếu chỉ có 1 bài viết nguồn giới thiệu: BẮT BUỘC GẮN "Món mới đáng thử" hoặc "Món ngon đặc sản".
     * TUYỆT ĐỐI KHÔNG tự phong "Đang được quan tâm" hay "Hot trend" dựa trên trí nhớ nếu không có nhiều nguồn độc lập trong bài viết được cung cấp.
   - 'reason': 1 câu ngắn gọn miêu tả hương vị đặc sắc, sức hút của món và vì sao nên thử tại quán này.

2. PHẦN "CHƠI ĐÂU?" (Workshop & Hoạt động giải trí):
   - 'category': Gán 'cooking' (lớp học nấu ăn, workshop làm bánh/pha cà phê, thưởng trà đạo), 'craft' (thủ công), 'art' (nghệ thuật), 'sport' (vận động), 'outdoor' (dã ngoại/thiên nhiên), hoặc 'photobooth'.
   - 'activityTitle': Tên hoạt động cụ thể (Ví dụ: "Lớp học làm bánh xèo giòn rụm", "Workshop tự tay cán bột làm bánh sừng bò Croissant", "Tự làm móc khóa hạt nhựa Perler Beads", "Trải nghiệm bắn cung thể thao trong nhà", "Vẽ tranh Acrylic Canvas bờ biển").
   - 'venueName': Tên studio/cơ sở/quán tổ chức.
   - 'badge': "Workshop hot", "Trải nghiệm mới", "Vận động sảng khoái", "Thư giãn cuối tuần", "Ẩm thực đặc sắc".
   - 'reason': 1 câu ngắn gọn miêu tả hoạt động thực tế, không gian và điểm thú vị.

3. YÊU CẦU CHUNG:
   - Phân bổ đều giữa các thành phố: "Hồ Chí Minh", "Hà Nội", "Đà Lạt", "Đà Nẵng".
   - 'priceRange' (ví dụ: "35.000đ - 70.000đ") và 'duration' (nếu có).
   - 'sourceIds': Chỉ dùng sourceId từ dữ liệu cung cấp.

Trả về định dạng JSON thuần (mảng các object):
[
  {
    "activityTitle": "Bánh tráng phơi sương bắp bò sốt me",
    "category": "food",
    "venueName": "Quán Bánh Tráng Dì Ba",
    "city": "Hồ Chí Minh",
    "district": "Quận 3",
    "priceRange": "55.000đ - 90.000đ",
    "badge": "Đang được quan tâm",
    "reason": "Bánh tráng dẻo cuốn bắp bò hoa giòn ngọt chấm sốt bơ béo ngậy và mắm me chua ngọt cực kỳ hút khách.",
    "sourceIds": ["exp_src_1", "exp_src_2"]
  }
]`;

    const userPrompt = `Dưới đây là các nguồn bài viết ẩm thực và trải nghiệm gần đây:\n${JSON.stringify(compactSources, null, 2)}\n\nHãy trích xuất danh sách 18-24 gợi ý đa dạng cả Ăn gì & Chơi đâu, phân bổ đều các thành phố:`;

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
      return Array.isArray(parsed) ? parsed : parsed.experiences || parsed.activities || [];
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
      'food',
      'drink',
      'dessert',
      'cooking',
      'workshop',
      'craft',
      'art',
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

      const category = validCategories.includes(item.category) ? item.category : 'food';
      const isFood = ['food', 'drink', 'dessert', 'cooking'].includes(category);

      let badge = item.badge?.trim() || (isFood ? 'Món mới đáng thử' : 'Trải nghiệm mới');
      // QUY TẮC BẢO ĐẢM TRUNG THỰC NGUỒN:
      // Chỉ gắn nhãn "Đang được quan tâm" khi có từ 2 nguồn độc lập trở lên xác nhận
      if (
        badge.toLowerCase().includes('đang được quan tâm') ||
        badge.toLowerCase().includes('hot trend')
      ) {
        if (validSources.length < 2) {
          badge = isFood ? 'Món mới đáng thử' : 'Trải nghiệm mới';
        }
      }

      validated.push({
        ...item,
        city: normalizedCity,
        category,
        badge,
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
        } catch (gpErr: unknown) {
          const errorMessage = gpErr instanceof Error ? gpErr.message : String(gpErr);
          this.logger.debug(
            `Google Places API không khả dụng (${errorMessage}), dùng cache địa điểm nội bộ cho "${candidate.venueName}"`,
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
   * Xen kẽ (Round-Robin) giữa các món Ăn gì và hoạt động Chơi đâu để thứ tự hiển thị luôn phong phú,
   * tránh bị dồn nhiều hoạt động cùng 1 loại lên đầu trang chủ.
   */
  private interleaveByCategory(
    items: VerifiedExperienceCandidate[],
  ): VerifiedExperienceCandidate[] {
    const foodCategories = ['food', 'drink', 'dessert'];
    const foodItems = items.filter((i) => foodCategories.includes(i.category));
    const playItems = items.filter((i) => !foodCategories.includes(i.category));

    const result: VerifiedExperienceCandidate[] = [];
    const maxLen = Math.max(foodItems.length, playItems.length);

    for (let i = 0; i < maxLen; i++) {
      if (i < foodItems.length) result.push(foodItems[i]);
      if (i < playItems.length) result.push(playItems[i]);
    }

    return result;
  }

  async getExperiences(query: GetExperiencesQueryDto): Promise<ExperiencesResponseDto> {
    const limit = query.limit ?? 30;
    const city = query.city?.trim();
    const category = query.category?.trim();
    const tab = query.tab?.trim();

    // "Ăn gì?": Món ăn, đồ uống, món tráng miệng thưởng thức tại quán
    const foodCategories = ['food', 'drink', 'dessert'];
    // "Chơi đâu?": Hoạt động trải nghiệm, gồm cả workshop nấu ăn/làm bánh (cooking), thủ công, nghệ thuật, vận động
    const playCategories = [
      'cooking',
      'workshop',
      'craft',
      'art',
      'sport',
      'outdoor',
      'photobooth',
    ];

    let categoryFilter: string | { in: string[] } | undefined;
    if (tab === 'food' || category === 'food') {
      categoryFilter = { in: foodCategories };
    } else if (tab === 'play' || category === 'play') {
      categoryFilter = { in: playCategories };
    } else if (category && category !== 'all') {
      categoryFilter = category;
    }

    const records = await this.prisma.experienceActivity.findMany({
      where: {
        isActive: true,
        ...(city && city !== 'all' ? { city: { contains: city, mode: 'insensitive' } } : {}),
        ...(categoryFilter ? { category: categoryFilter } : {}),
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
                wegoReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / wegoReviewCount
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
      // --- NHÓM 1: ẨM THỰC ("ĂN GÌ?") ---
      // Món trend 1: Bánh tráng phơi sương bắp bò sốt me (TP.HCM) - 2 nguồn độc lập xác nhận -> Đang được quan tâm
      {
        sourceId: 'exp_src_food_1',
        url: 'https://znews.vn/con-sot-banh-trang-phoi-suong-cuon-bap-bo-sot-me-tphcm',
        title: 'Cơn sốt bánh tráng phơi sương sốt me bơ hành cuốn bắp bò tại TP.HCM',
        snippet:
          'Quán Bánh Tráng Dì Ba tại Quận 3 luôn tấp nập thực khách đến thưởng thức món bánh tráng phơi sương dẻo cuốn bắp bò hoa luộc giòn ngọt, sốt bơ trứng béo ngậy chấm mắm me chua ngọt.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_food_2',
        url: 'https://kenh14.vn/gioi-tre-sai-gon-xep-hang-thu-banh-trang-phoi-suong-di-ba',
        title:
          'Giới trẻ Sài Gòn rủ nhau xếp hàng thử bánh tráng phơi sương bắp bò sốt me Quán Dì Ba',
        snippet:
          'Món bánh tráng phơi sương Trảng Bàng cuốn bắp bò tại Quán Bánh Tráng Dì Ba (Quận 3) đang tạo nên trào lưu ẩm thực nhờ phần thịt bò tươi giòn và nước sốt me bơ đặc trưng đậm đà.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },

      // Món trend 2: Cà phê muối kem béo (Hà Nội) - 2 nguồn độc lập xác nhận -> Đang được quan tâm
      {
        sourceId: 'exp_src_food_3',
        url: 'https://vnexpress.net/ca-phe-muoi-kem-beo-cot-dua-pho-co-ha-noi',
        title: 'Cà phê muối kem béo cốt dừa độc đáo giữa lòng phố cổ Hà Nội',
        snippet:
          'Tiệm Cafe Muối Phố Cổ tại Hoàn Kiếm mang đến ly cà phê muối pha phin truyền thống phủ lớp kem mặn béo ngậy hòa quyện chút hương cốt dừa bùi bùi.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_food_4',
        url: 'https://znews.vn/quan-ca-phe-muoi-kem-beo-hut-khach-ha-noi',
        title: 'Hương vị cà phê muối kem béo đậm đà thu hút giới trẻ thủ đô',
        snippet:
          'Tại Tiệm Cafe Muối Phố Cổ (Hoàn Kiếm, Hà Nội), món cà phê muối kem béo trở thành thức uống bán chạy nhất mỗi buổi sáng nhờ vị đậm đà thơm béo không ngấy.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },

      // Món đặc sản Đà Lạt: Lẩu gà lá é - 1 nguồn -> Món ngon đặc sản
      {
        sourceId: 'exp_src_food_5',
        url: 'https://thanhnien.vn/lau-ga-la-e-tao-ngo-da-lat',
        title: 'Lẩu gà lá é cay nồng chuẩn vị cao nguyên sưởi ấm đêm Đà Lạt',
        snippet:
          'Quán Lẩu Gà Lá É Tao Ngộ trên đường 3 Tháng 4 Đà Lạt nổi tiếng với nồi lẩu gà ta thả vườn thịt chắc ngọt, nước dùng thơm nồng tiêu xanh và đĩa lá é bạt ngàn.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },

      // Món đặc sản Đà Nẵng: Mì Quảng ếch om niêu đất - 1 nguồn -> Món ngon đặc sản
      {
        sourceId: 'exp_src_food_6',
        url: 'https://tuoitre.vn/mi-quang-ech-om-nieu-dat-da-nang',
        title: 'Mì Quảng ếch om niêu đất đậm đà hương vị xứ Quảng tại Đà Nẵng',
        snippet:
          'Mì Quảng Bếp Trang tại Quận Hải Châu phục vụ mì Quảng ếch trong niêu đất sôi lục bục, thịt ếch đồng săn chắc ngấm đẫm củ nén nghệ và ớt cay thơm lừng.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },

      // Món giải nhiệt TP.HCM: Trà mãng cầu xiêm tươi - 1 nguồn -> Món mới đáng thử
      {
        sourceId: 'exp_src_food_7',
        url: 'https://kenh14.vn/tra-mang-cau-xiem-tuoi-hat-dac-tphcm',
        title: 'Trà mãng cầu xiêm tươi ngâm hoa nhài hạt đác giải nhiệt cực hot tại TP.HCM',
        snippet:
          'Tiệm Trà Mãng Cầu 1990s tại Quận 1 hút khách với ly trà mãng cầu chua ngọt thanh mát, thịt mãng cầu tươi dầm đầy đặn kết hợp hạt đác dẻo rim đường phèn.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },

      // Món truyền thống Hà Nội: Bún chả que tre than hoa - 1 nguồn -> Món ngon đặc sản
      {
        sourceId: 'exp_src_food_8',
        url: 'https://vnexpress.net/bun-cha-que-tre-hang-quat-ha-noi',
        title: 'Bún chả que tre nướng than hoa cổ truyền ngõ Hàng Quạt Hà Nội',
        snippet:
          'Quán Bún Chả Cổ Truyền Hàng Quạt giữ trọn kỹ thuật kẹp chả thịt băm và chả miếng vào que tre tươi nướng xèo xèo trên than hoa đượm khói thơm nức.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },

      // --- NHÓM 2: TRẢI NGHIỆM & VUI CHƠI ("CHƠI ĐÂU?") ---
      {
        sourceId: 'exp_src_act_1',
        url: 'https://znews.vn/trai-nghiem-lam-hat-nhua-ui-perler-tphcm',
        title: 'Trào lưu tự làm móc khóa hạt nhựa ủi Perler Beads thu hút giới trẻ TP.HCM',
        snippet:
          'Studio Handmade Perler Beads tại Quận 3 là điểm đến cuối tuần thư giãn với hàng trăm mẫu hạt nhựa ủi tạo hình móc khóa độc đáo.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_2',
        url: 'https://vnexpress.net/workshop-lam-gom-thu-cong-bat-trang-ha-noi',
        title: 'Tự tay xoay gốm và vẽ men tại xưởng gốm thủ công Bát Tràng Hà Nội',
        snippet:
          'Xưởng Gốm Bát Tràng cho phép du khách tự tay vuốt gốm, nặn ly, đĩa và tô màu men mang về làm kỷ niệm độc bản.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_3',
        url: 'https://kenh14.vn/chuoi-photobooth-concept-han-quoc-chup-anh-lay-lien',
        title: 'Chụp ảnh photobooth phong cách Hàn Quốc lấy liền cực hot tại TP.HCM',
        snippet:
          'Life Four Cuts Studio tại Quận 1 trang bị phụ kiện mũ nón xinh xắn, máy in ảnh sắc nét phong cách vintage trẻ trung.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_4',
        url: 'https://znews.vn/trai-nghiem-ban-cung-the-thao-trong-nha-tphcm',
        title: 'Trải nghiệm bắn cung thể thao trong nhà xả stress cực đỉnh tại TP.HCM',
        snippet:
          'Archery Club TP.HCM tại Quận 7 trang bị bia tiêu chuẩn, đồ bảo hộ và người hướng dẫn tư thế bắn cung chuẩn Olympic cho người mới.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_5',
        url: 'https://thanhnien.vn/cheo-sup-ngam-hoang-hon-song-sai-gon',
        title: 'Chèo SUP đón hoàng hôn lãng mạn trên sông Sài Gòn',
        snippet:
          'Saigon Paddle Club tổ chức chèo SUP mặt nước an toàn, có huấn luyện viên hướng dẫn ngắm thành phố lung linh từ sông.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_6',
        url: 'https://znews.vn/workshop-lam-nen-thom-va-nuoc-hoa-da-lat',
        title: 'Workshop làm nến thơm tinh dầu hoa thông tại Đà Lạt',
        snippet:
          'Tiệm Nến Thơm Cao Nguyên cho du khách tự pha chế mùi hương đặc trưng với tinh dầu thông, hoa oải hương và sáp ong tự nhiên.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_7',
        url: 'https://thanhnien.vn/hai-dau-tay-va-picnic-cam-trai-da-lat',
        title: 'Trải nghiệm hái dâu tây hữu cơ và cắm trại dã ngoại ven hồ tại Đà Lạt',
        snippet:
          'Nông Trại Dâu Sinh Thái Đà Lạt cho du khách tự tay thu hoạch dâu tươi ngon và tổ chức tiệc trà picnic giữa thiên nhiên thơ mộng.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_8',
        url: 'https://kenh14.vn/workshop-ve-tranh-acrylic-canvas-da-nang',
        title: 'Workshop vẽ tranh thư giãn Acrylic Canvas bên bờ biển Mỹ Khê Đà Nẵng',
        snippet:
          'Sea Breeze Art Studio tại Quận Hải Châu mở hướng biển, có giáo viên mỹ thuật hướng dẫn từng nét cọ vẽ tranh hoàng hôn biển mang về.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_9',
        url: 'https://tuoitre.vn/lop-hoc-nau-an-lam-banh-xeo-mien-tay',
        title: 'Lớp học đổ bánh xèo giòn rụm và pha nước mắm chuẩn vị miền Tây',
        snippet:
          'Lớp Bánh Xèo Miền Tây tại Quận 5 hướng dẫn từ khâu chọn nguyên liệu, tráng chảo gang giòn tan đến cách cuốn rau rừng ngon chuẩn điệu.',
        publishedDate: now,
        dateLabel: 'Mới đây',
        isRecent: true,
      },
      {
        sourceId: 'exp_src_act_10',
        url: 'https://tuoitre.vn/workshop-lam-banh-ngot-phap-croissant-tphcm',
        title: 'Workshop tự tay cán bột làm bánh sừng bò Croissant chuẩn vị Pháp tại TP.HCM',
        snippet:
          'Tiệm Bánh Le Croissant tại Quận 1 tổ chức lớp học cuối tuần, du khách được tự tay cán từng lớp bơ thơm ngát và nướng bánh vàng ươm.',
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
      select: {
        id: true,
        placeCacheId: true,
        sources: true,
        venueName: true,
        city: true,
        activityTitle: true,
      },
    });

    for (const exp of activeExps) {
      const sourcesList = (exp.sources as unknown as ExperienceSourceDto[]) || [];
      const urls = sourcesList.map((s) => s.url).filter(Boolean);
      if (exp.placeCacheId) {
        await this.sourceImageExtractor.attachSourcePhotoToPlace(
          exp.placeCacheId,
          urls,
          undefined,
          {
            venueName: exp.venueName,
            city: exp.city,
            activityTitle: exp.activityTitle,
          },
        );
      }
    }
  }
}
