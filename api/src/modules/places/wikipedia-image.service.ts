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

      // 2. Lấy page summary — có thumbnail + originalimage
      const res = await axios.get<WikipediaSummaryResponse>(
        `https://vi.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
        {
          headers: { 'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)' },
          timeout: 5000,
        },
      );

      // Dùng thumbnail nguyên bản do API trả về (tránh rate limit và lỗi 400 Bad Request)
      // Không tự động đổi width (vd 800px) vì Wikimedia Commons sẽ trả về 400 nếu size không hợp lệ
      const img = res.data.thumbnail;
      if (!img?.source) return null;

      this.logger.log(`Wikipedia image found for "${placeName}" → "${title}"`);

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
   * Trả về tên trang đầu tiên match, hoặc null.
   */
  private async searchTitle(query: string): Promise<string | null> {
    try {
      const res = await axios.get<[string, string[]]>(
        'https://vi.wikipedia.org/w/api.php',
        {
          params: {
            action: 'opensearch',
            search: query,
            limit: 1,
            format: 'json',
          },
          headers: { 'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)' },
          timeout: 5000,
        },
      );

      // opensearch trả về: [query, [titles], [descriptions], [urls]]
      const titles = res.data?.[1];
      return titles?.[0] ?? null;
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
