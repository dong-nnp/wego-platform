import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { PhotoSource } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';

@Injectable()
export class SourceImageExtractorService {
  private readonly logger = new Logger(SourceImageExtractorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  /**
   * Trích xuất URL ảnh chất lượng cao (og:image / twitter:image) từ bài viết nguồn (Znews, Kenh14, VnExpress, Foody...)
   */
  async extractOgImageFromUrl(articleUrl: string): Promise<string | null> {
    if (!articleUrl || !articleUrl.startsWith('http')) return null;

    try {
      const response = await axios.get(articleUrl, {
        timeout: 4000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        maxContentLength: 500 * 1024, // Chỉ đọc tối đa 500KB đầu để tối ưu tốc độ
        responseType: 'text',
      });

      const html = String(response.data || '');
      if (!html) return null;

      // 1. Tìm thẻ <meta property="og:image" content="..." />
      const ogMatch =
        html.match(/<meta\s+[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i) ||
        html.match(/<meta\s+[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
      if (ogMatch && ogMatch[1] && ogMatch[1].startsWith('http')) {
        return ogMatch[1].trim();
      }

      // 2. Tìm thẻ <meta name="twitter:image" content="..." />
      const twitterMatch =
        html.match(/<meta\s+[^>]*name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i) ||
        html.match(/<meta\s+[^>]*content=["']([^"']+)["'][^>]*name=["']twitter:image["']/i);
      if (twitterMatch && twitterMatch[1] && twitterMatch[1].startsWith('http')) {
        return twitterMatch[1].trim();
      }

      return null;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.debug(`Không thể cào og:image từ "${articleUrl}": ${message}`);
      return null;
    }
  }

  /**
   * Nguồn 2: Tự động trích xuất ảnh thật từ bài viết nguồn và liên kết vào PlacePhoto của địa điểm
   */
  async attachSourcePhotoToPlace(
    placeCacheId: number,
    articleUrls: string[],
    fallbackThumbnail?: string,
  ): Promise<string | null> {
    if (!placeCacheId) return null;

    // Kiểm tra xem địa điểm đã có ảnh thật (USER_UPLOAD hoặc không phải ảnh minh họa) chưa
    const existingRealPhoto = await this.prisma.placePhoto.findFirst({
      where: {
        placeCacheId,
        isIllustrative: false,
      },
    });

    if (existingRealPhoto) {
      return existingRealPhoto.url;
    }

    let candidateImageUrl: string | null = null;

    // 1. Cố gắng cào og:image chất lượng cao từ các link bài báo
    for (const url of articleUrls) {
      if (!url) continue;
      const ogUrl = await this.extractOgImageFromUrl(url);
      if (ogUrl) {
        candidateImageUrl = ogUrl;
        break;
      }
    }

    // 2. Nếu không lấy được og:image, dùng thumbnail có sẵn từ Serper (nếu có)
    if (!candidateImageUrl && fallbackThumbnail && fallbackThumbnail.startsWith('http')) {
      candidateImageUrl = fallbackThumbnail;
    }

    if (!candidateImageUrl) return null;

    // 3. Tải lên Cloudinary để tối ưu CDN và không bị lỗi hotlink / 403 Forbidden từ các trang báo
    let finalPhotoUrl = candidateImageUrl;
    try {
      finalPhotoUrl = await this.cloudinaryService.uploadFromUrl(candidateImageUrl, 'wego_places');
    } catch {
      this.logger.warn(
        `Upload ảnh cào lên Cloudinary thất bại cho place #${placeCacheId}, dùng URL gốc.`,
      );
    }

    try {
      // Hạ cờ isPrimary của các ảnh minh họa cũ (nếu có)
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
          isIllustrative: false, // Ảnh thật thực tế từ bài viết báo chí
        },
      });

      this.logger.log(
        `✅ [Nguồn 2] Đã gán ảnh thật từ bài viết cho địa điểm #${placeCacheId}: ${finalPhotoUrl}`,
      );
      return created.url;
    } catch (err: unknown) {
      this.logger.warn(`Lỗi khi lưu PlacePhoto thật từ bài viết cho place #${placeCacheId}:`, err);
      return null;
    }
  }
}
