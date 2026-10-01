import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

/**
 * Tìm ảnh đại diện từ Vietnamese Wikipedia cho các địa điểm nổi tiếng.
 *
 * Flow: opensearch (tìm tên trang) → page/summary (lấy ảnh).
 * API miễn phí, không cần key, chỉ cần tuân thủ User-Agent policy.
 *
 * Giới hạn: chỉ hoạt động tốt cho landmark/di tích nổi tiếng có trang
 * Wikipedia riêng. Quán cafe, nhà hàng thường không có.
 */

export interface WikipediaImage {
  url: string;
  width: number | null;
  height: number | null;
  pageTitle: string;
}

function normalizeVietnamese(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BAD_IMAGE_PATTERNS = [
  'map',
  'bản đồ',
  'bando',
  'location',
  'locator',
  '.svg',
  'flag',
  'emblem',
  'coat_of_arms',
  'logo',
  'diagram',
  'plan',
  'pog.svg',
  'symbol',
];

@Injectable()
export class WikipediaImageService {
  private readonly logger = new Logger(WikipediaImageService.name);

  /**
   * Tìm ảnh đại diện trên vi.wikipedia.org cho một tên địa điểm.
   * Trả về null nếu không tìm thấy trang, trang không khớp, hoặc ảnh là bản đồ/sơ đồ.
   */
  async findImage(placeName: string): Promise<WikipediaImage | null> {
    try {
      // 1. Tìm tên trang Wikipedia khớp chặt chẽ với tên địa điểm
      const title = await this.searchTitle(placeName);
      if (!title) return null;

      // Gọi MediaWiki Action API để lấy thumbnail
      const { data } = await axios.get(
        `https://vi.wikipedia.org/w/api.php?action=query&prop=pageimages&titles=${encodeURIComponent(title)}&redirects=1&pithumbsize=1600&format=json`,
        {
          headers: { 'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)' },
          timeout: 5000,
        },
      );

      const pages = data.query?.pages;
      if (!pages) return null;

      const pageId = Object.keys(pages)[0];
      const pageInfo = pages[pageId];
      const img = pageInfo?.thumbnail;
      const pageImageName = (pageInfo?.pageimage || '').toLowerCase();

      if (!img?.source) return null;

      // 2. Loại bỏ hoàn toàn bản đồ, sơ đồ, cờ, phù hiệu, logo, SVG
      const imgSrcLower = img.source.toLowerCase();
      if (
        BAD_IMAGE_PATTERNS.some((p) => pageImageName.includes(p)) ||
        BAD_IMAGE_PATTERNS.some((p) => imgSrcLower.includes(p))
      ) {
        this.logger.debug(
          `Bỏ qua ảnh không hợp lệ (bản đồ/sơ đồ/svg) cho "${placeName}": ${pageImageName || img.source}`,
        );
        return null;
      }

      this.logger.log(`Wikipedia image (1600px) found for "${placeName}" → "${title}"`);

      return {
        url: img.source,
        width: img.width ?? null,
        height: img.height ?? null,
        pageTitle: title,
      };
    } catch (error) {
      this.logger.debug(
        `Wikipedia image not found for "${placeName}": ${error instanceof Error ? error.message : 'unknown'}`,
      );
      return null;
    }
  }

  /**
   * Search vi.wikipedia.org bằng opensearch API.
   * Yêu cầu tên trang Wikipedia phải thực sự khớp với tên địa điểm truy vấn.
   */
  private async searchTitle(query: string): Promise<string | null> {
    try {
      const res = await axios.get<[string, string[]]>(
        'https://vi.wikipedia.org/w/api.php',
        {
          params: {
            action: 'opensearch',
            search: query,
            limit: 5,
            format: 'json',
          },
          headers: { 'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)' },
          timeout: 5000,
        },
      );

      const titles = res.data?.[1] || [];
      const excludeKeywords = [
        '(tiểu thuyết)',
        '(phim)',
        '(nhạc kịch)',
        '(bài hát)',
        '(album)',
        '(truyện tranh)',
        '(trò chơi)',
        '(ca sĩ)',
        '(nhạc sĩ)',
        '(diễn viên)',
        '(cầu thủ)',
        '(vận động viên)',
        '(người)',
        '(chính khách)',
      ];

      const normQuery = normalizeVietnamese(query);

      for (const t of titles) {
        const tLower = t.toLowerCase();
        if (excludeKeywords.some((kw) => tLower.includes(kw))) {
          continue;
        }

        const normTitle = normalizeVietnamese(t);
        // Bắt buộc tên bài viết Wikipedia phải chứa hoặc trùng với tên địa điểm
        if (
          normTitle === normQuery ||
          normTitle.includes(normQuery) ||
          normQuery.includes(normTitle)
        ) {
          return t;
        }
      }

      return null;
    } catch {
      return null;
    }
  }
}

/** Shape trả về từ Wikipedia REST API page/summary */
interface WikipediaSummaryResponse {
  title: string;
  thumbnail?: { source: string; width: number; height: number };
  originalimage?: { source: string; width: number; height: number };
}
