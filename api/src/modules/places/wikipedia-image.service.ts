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

@Injectable()
export class WikipediaImageService {
  private readonly logger = new Logger(WikipediaImageService.name);

  /**
   * Tìm ảnh đại diện trên vi.wikipedia.org cho một tên địa điểm.
   * Trả về null nếu không tìm thấy trang hoặc trang không có ảnh.
   */
  async findImage(placeName: string): Promise<WikipediaImage | null> {
    try {
      // 1. Tìm tên trang Wikipedia phù hợp nhất
      const title = await this.searchTitle(placeName);
      if (!title) return null;

      // Gọi MediaWiki Action API để lấy thumbnail với kích thước lớn nhất có thể cho frontend (1600px)
      // Thêm redirects=1 để tự động follow redirect pages (ví dụ: "Nhà thờ Đức Bà Sài Gòn" -> "Nhà thờ chính tòa Đức Bà Sài Gòn")
      const { data } = await axios.get(
        `https://vi.wikipedia.org/w/api.php?action=query&prop=pageimages&titles=${encodeURIComponent(title)}&redirects=1&pithumbsize=1600&format=json`,
        {
          headers: { 'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)' },
          timeout: 5000,
        },
      );

      const pages = data.query?.pages;
      if (!pages) return null;

      // Lấy page đầu tiên trong object pages
      const pageId = Object.keys(pages)[0];
      const img = pages[pageId]?.thumbnail;

      if (!img?.source) return null;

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
   * Lọc bỏ các bài viết giải trí/tiểu thuyết/phim ảnh, ưu tiên trang địa danh/công trình.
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

      // opensearch trả về: [query, [titles], [descriptions], [urls]]
      const titles = res.data?.[1] || [];
      const excludeKeywords = ['(tiểu thuyết)', '(phim)', '(nhạc kịch)', '(bài hát)', '(album)', '(truyện tranh)', '(trò chơi)'];
      const matched = titles.find(
        (t) => !excludeKeywords.some((kw) => t.toLowerCase().includes(kw)),
      );
      return matched ?? titles[0] ?? null;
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
