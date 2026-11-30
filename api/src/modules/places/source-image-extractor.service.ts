import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { PhotoSource } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';

export interface PlacePhotoContext {
  venueName?: string;
  city?: string;
  activityTitle?: string;
}

const IMAGE_BLACKLIST_KEYWORDS = [
  'logo', 'icon', 'favicon', 'avatar', 'banner', 'badge', 'placeholder',
  'default', 'button', 'arrow', 'social', 'widget', 'blank', 'no-image',
  'rating', 'star', 'footer', 'header-bg', 'map', 'marker', 'sprite',
  'tinmoi', 'tin-moi', 'thanhnien-static', 'static.mediacdn', 'bumper',
  'default-avatar', 'share-default', 'thumb_default', 'thumbnailtinmoi',
];

@Injectable()
export class SourceImageExtractorService {
  private readonly logger = new Logger(SourceImageExtractorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  /**
   * Trích xuất URL ảnh chất lượng cao (og:image / twitter:image) từ bài viết nguồn (Znews, Kenh14, VnExpress, Foody...)
   * Loại bỏ triệt để các banner, intro video, tin mới tĩnh.
   */
  async extractOgImageFromUrl(articleUrl: string): Promise<string | null> {
    if (!articleUrl || !articleUrl.startsWith('http')) return null;

    try {
      const response = await axios.get(articleUrl, {
        timeout: 4000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        maxContentLength: 500 * 1024,
        responseType: 'text',
      });

      const html = String(response.data || '');
      if (!html) return null;

      // 1. Tìm thẻ <meta property="og:image" content="..." />
      const ogMatch =
        html.match(/<meta\s+[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i) ||
        html.match(/<meta\s+[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
      if (ogMatch && ogMatch[1] && ogMatch[1].startsWith('http')) {
        const url = ogMatch[1].trim();
        const low = url.toLowerCase();
        if (!IMAGE_BLACKLIST_KEYWORDS.some((k) => low.includes(k))) {
          return url;
        }
      }

      // 2. Tìm thẻ <meta name="twitter:image" content="..." />
      const twitterMatch =
        html.match(/<meta\s+[^>]*name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i) ||
        html.match(/<meta\s+[^>]*content=["']([^"']+)["'][^>]*name=["']twitter:image["']/i);
      if (twitterMatch && twitterMatch[1] && twitterMatch[1].startsWith('http')) {
        const url = twitterMatch[1].trim();
        const low = url.toLowerCase();
        if (!IMAGE_BLACKLIST_KEYWORDS.some((k) => low.includes(k))) {
          return url;
        }
      }

      return null;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.debug(`Không thể cào og:image từ "${articleUrl}": ${message}`);
      return null;
    }
  }

  /**
   * Tự động tìm kiếm ảnh thực tế qua Serper Images (nếu có API Key trong .env)
   */
  async searchSerperImages(query: string): Promise<string | null> {
    const apiKey = process.env.SERPER_API_KEY;
    if (!apiKey) return null;

    try {
      const res = await axios.post(
        'https://google.serper.dev/images',
        { q: query, gl: 'vn', hl: 'vi', num: 6 },
        {
          headers: {
            'X-API-KEY': apiKey,
            'Content-Type': 'application/json',
          },
          timeout: 6000,
        },
      );

      const images = res.data?.images || [];
      for (const item of images) {
        const u = item.imageUrl;
        if (!u || !u.startsWith('http')) continue;
        const low = u.toLowerCase();
        if (IMAGE_BLACKLIST_KEYWORDS.some((k) => low.includes(k))) continue;
        if (low.endsWith('.svg') || low.endsWith('.gif')) continue;
        return u;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.debug(`Serper Images fallback lỗi cho "${query}": ${message}`);
    }
    return null;
  }

  /**
   * Tự động tìm kiếm ảnh MIỄN PHÍ 100% qua DuckDuckGo (HOÀN TOÀN KHÔNG CẦN BẤT KỲ API KEY NÀO)
   */
  async searchDuckDuckGoImagesFree(query: string): Promise<string | null> {
    try {
      const tokenRes = await axios.get(`https://duckduckgo.com/?q=${encodeURIComponent(query)}`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        },
        timeout: 4000,
      });

      const vqd = tokenRes.data?.match(/vqd=([\d-]+)/)?.[1];
      if (!vqd) return null;

      const imgRes = await axios.get(
        `https://duckduckgo.com/i.js?l=wt-wt&o=json&q=${encodeURIComponent(query)}&vqd=${vqd}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          },
          timeout: 5000,
        },
      );

      const results = imgRes.data?.results || [];
      for (const item of results) {
        const u = item.image;
        if (!u || !u.startsWith('http')) continue;
        const low = u.toLowerCase();
        if (IMAGE_BLACKLIST_KEYWORDS.some((k) => low.includes(k))) continue;
        if (low.endsWith('.svg') || low.endsWith('.gif')) continue;
        return u;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.debug(`DuckDuckGo free image search lỗi cho "${query}": ${message}`);
    }
    return null;
  }

  /**
   * Tự động tìm kiếm ảnh thực tế:
   * 1. Ưu tiên Serper Images nếu có key.
   * 2. Nếu không có key / hết hạn, tự động dùng DuckDuckGo Images miễn phí 100%.
   */
  async searchRealPhotoFallback(context: PlacePhotoContext): Promise<string | null> {
    const query = [
      context.venueName,
      context.city,
      context.activityTitle ? context.activityTitle.slice(0, 30) : '',
      'món ăn quán',
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    if (!query) return null;

    // 1. Thử Serper (nếu có key trong .env)
    const serperImg = await this.searchSerperImages(query);
    if (serperImg) return serperImg;

    // 2. Fallback sang DuckDuckGo hoàn toàn miễn phí không cần API key
    return await this.searchDuckDuckGoImagesFree(query);
  }

  /**
   * Tự động trích xuất hoặc cào ảnh thật cho địa điểm:
   * 1. Ưu tiên og:image từ bài báo nguồn.
   * 2. Nếu không có, tự động cào ảnh thật bằng Google Images (Serper Images API).
   * 3. Upload lên Cloudinary và lưu vào cơ sở dữ liệu PlacePhoto.
   */
  async attachSourcePhotoToPlace(
    placeCacheId: number,
    articleUrls: string[],
    fallbackThumbnail?: string,
    context?: PlacePhotoContext,
  ): Promise<string | null> {
    if (!placeCacheId) return null;

    // 0. Kiểm tra nếu địa điểm đã có ảnh thì bỏ qua
    const existingPhoto = await this.prisma.placePhoto.findFirst({
      where: { placeCacheId },
    });

    if (existingPhoto) {
      return existingPhoto.url;
    }

    let candidateImageUrl: string | null = null;

    // 1. ƯU TIÊN SỐ 1: Tự động tìm kiếm ảnh thực tế đích danh theo quán + món ăn (Serper / DuckDuckGo)
    if (context?.venueName) {
      candidateImageUrl = await this.searchRealPhotoFallback(context);
    }

    // 2. Nếu chưa có context từ ngoài truyền vào, lấy thông tin từ PlaceCache để tìm đích danh
    if (!candidateImageUrl) {
      const place = await this.prisma.placeCache.findUnique({
        where: { id: placeCacheId },
        select: { name: true, formattedAddress: true },
      });
      if (place?.name) {
        const city = place.formattedAddress?.split(',').slice(-2, -1)[0]?.trim();
        candidateImageUrl = await this.searchRealPhotoFallback({
          venueName: place.name,
          city,
        });
      }
    }

    // 3. Dự phòng cấp 2: Cố gắng cào og:image từ các link bài báo (chỉ dùng khi không tìm thấy ảnh đích danh)
    if (!candidateImageUrl) {
      for (const url of articleUrls) {
        if (!url) continue;
        const ogUrl = await this.extractOgImageFromUrl(url);
        if (ogUrl) {
          candidateImageUrl = ogUrl;
          break;
        }
      }
    }

    // 4. Dự phòng cấp 3: Thử dùng fallbackThumbnail nếu có
    if (!candidateImageUrl && fallbackThumbnail && fallbackThumbnail.startsWith('http')) {
      const low = fallbackThumbnail.toLowerCase();
      if (!IMAGE_BLACKLIST_KEYWORDS.some((k) => low.includes(k))) {
        candidateImageUrl = fallbackThumbnail;
      }
    }

    if (!candidateImageUrl) return null;

    // 5. Tải lên Cloudinary để tối ưu CDN và tránh lỗi hotlink từ nguồn gốc
    let finalPhotoUrl = candidateImageUrl;
    try {
      finalPhotoUrl = await this.cloudinaryService.uploadFromUrl(candidateImageUrl, 'wego_places');
    } catch {
      this.logger.warn(
        `Upload ảnh cào lên Cloudinary thất bại cho place #${placeCacheId}, dùng URL gốc.`,
      );
    }

    try {
      // Hạ cờ isPrimary của ảnh cũ (nếu có)
      await this.prisma.placePhoto.updateMany({
        where: { placeCacheId },
        data: { isPrimary: false },
      });

      // Lưu ảnh thật vào kho ảnh của địa điểm
      const created = await this.prisma.placePhoto.create({
        data: {
          placeCacheId,
          url: finalPhotoUrl,
          source: PhotoSource.USER_UPLOAD,
          isPrimary: true,
          isIllustrative: false,
        },
      });

      this.logger.log(
        `✅ [Tự động cào ảnh] Đã gán ảnh thật cho địa điểm #${placeCacheId}: ${finalPhotoUrl}`,
      );
      return created.url;
    } catch (err: unknown) {
      this.logger.warn(`Lỗi khi lưu PlacePhoto thật cho place #${placeCacheId}:`, err);
      return null;
    }
  }
}
