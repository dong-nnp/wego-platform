import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { PrismaClient, PhotoSource } from '@prisma/client';
import { v2 as cloudinary } from 'cloudinary';
import axios from 'axios';
import { PassThrough } from 'stream';

// Load api/.env
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function uploadToCloudinary(buffer: Buffer, folder = 'wego_places'): Promise<string> {
  return new Promise((resolve, reject) => {
    let finished = false;
    const timer = setTimeout(() => {
      if (!finished) {
        finished = true;
        reject(new Error('Cloudinary upload timeout (15s)'));
      }
    }, 15000);

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        transformation: {
          quality: 'auto',
          fetch_format: 'auto',
          flags: 'strip_profile',
        },
      },
      (err, result) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        if (err || !result?.secure_url) {
          return reject(err || new Error('No secure url returned'));
        }
        resolve(result.secure_url);
      },
    );
    const pass = new PassThrough();
    pass.end(buffer);
    pass.pipe(uploadStream);
  });
}

// Concurrency runner helper
async function pMap<T, R>(items: T[], fn: (item: T, idx: number) => Promise<R>, concurrency = 5): Promise<R[]> {
  const results: R[] = [];
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const curIdx = index++;
      try {
        results[curIdx] = await fn(items[curIdx], curIdx);
      } catch (e: any) {
        // error handled in fn
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

async function main() {
  console.log('🚀 Bắt đầu Import ảnh từ wego-places-verified-photos.json...');

  const jsonPath = path.resolve(__dirname, '../wego-places-verified-photos.json');
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`File ${jsonPath} không tồn tại!`);
  }

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const verifiedItems: any[] = data.places.filter(
    (p: any) => p.status === 'VERIFIED' && p.imageUrl && p.imageUrl.startsWith('http'),
  );

  console.log(`📋 Tổng số bản ghi VERIFIED có link ảnh: ${verifiedItems.length}`);

  // Lấy toàn bộ địa điểm và ảnh hiện có trong database
  const dbPlaces = await prisma.placeCache.findMany({
    select: {
      id: true,
      name: true,
      formattedAddress: true,
      photos: { select: { id: true, url: true, isPrimary: true } },
    },
  });

  console.log(`🏢 Tổng số địa điểm PlaceCache trong DB: ${dbPlaces.length}`);

  // Gom các mục theo địa điểm DB duy nhất để tránh import trùng
  const placeTargetMap = new Map<number, { place: any; verified: any }>();

  for (const item of verifiedItems) {
    let matched = dbPlaces.find(
      (dp) => dp.formattedAddress && item.formattedAddress && dp.formattedAddress.trim() === item.formattedAddress.trim(),
    );
    if (!matched) {
      matched = dbPlaces.find(
        (dp) =>
          dp.name.trim().toLowerCase() === item.name.trim().toLowerCase() &&
          dp.formattedAddress &&
          item.formattedAddress &&
          dp.formattedAddress.toLowerCase().includes(item.formattedAddress.toLowerCase().slice(0, 15)),
      );
    }

    if (matched && !placeTargetMap.has(matched.id)) {
      placeTargetMap.set(matched.id, { place: matched, verified: item });
    }
  }

  const targets = Array.from(placeTargetMap.values());
  console.log(`🎯 Khớp chính xác được ${targets.length} địa điểm duy nhất trong DB!`);

  let successCount = 0;
  let skippedAlreadyHas = 0;
  let failedCount = 0;

  await pMap(
    targets,
    async ({ place, verified }, idx) => {
      // Kiểm tra nếu địa điểm đã có ảnh từ batch này hoặc ảnh Cloudinary trùng
      const hasCloudinaryOrUserPhoto = place.photos.some(
        (p: any) => p.url.includes('cloudinary') || p.url.includes('wego_places'),
      );
      if (hasCloudinaryOrUserPhoto && place.photos.length > 0) {
        skippedAlreadyHas++;
        return;
      }

      try {
        // Tải ảnh về
        const res = await axios.get(verified.imageUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            Referer: verified.sourceUrl || verified.imageUrl,
          },
          timeout: 9000,
          responseType: 'arraybuffer',
        });

        const buffer = Buffer.from(res.data);
        if (buffer.length < 5000) {
          // Bỏ qua ảnh quá nhỏ (pixel rác, icon 1x1)
          failedCount++;
          return;
        }

        // Đẩy lên Cloudinary
        let finalUrl = verified.imageUrl;
        try {
          finalUrl = await uploadToCloudinary(buffer);
        } catch (uploadErr: any) {
          // Fallback giữ link gốc nếu Cloudinary gặp lỗi
          finalUrl = verified.imageUrl;
        }

        // Parse kích thước nếu có
        let width: number | undefined;
        let height: number | undefined;
        if (verified.imageDimensions && typeof verified.imageDimensions === 'string') {
          const dimParts = verified.imageDimensions.split('x').map((n: string) => parseInt(n.trim(), 10));
          if (dimParts.length === 2 && !isNaN(dimParts[0]) && !isNaN(dimParts[1])) {
            width = dimParts[0];
            height = dimParts[1];
          }
        }

        const isPrimary = place.photos.length === 0 || !place.photos.some((p: any) => p.isPrimary);

        await prisma.placePhoto.create({
          data: {
            placeCacheId: place.id,
            url: finalUrl,
            source: PhotoSource.USER_UPLOAD,
            isPrimary,
            isIllustrative: true,
            width,
            height,
          },
        });

        successCount++;
        if (successCount % 20 === 0 || successCount === 1) {
          console.log(
            `[${successCount}/${targets.length}] ✅ Đã nạp thành công: ${place.name} (#${place.id}) -> ${finalUrl.slice(0, 65)}...`,
          );
        }
      } catch (err: any) {
        failedCount++;
        // console.warn(`[Lỗi] ${place.name}: ${err.message}`);
      }
    },
    6, // Concurrency 6 workers
  );

  console.log('\n=============================================');
  console.log('🎉 BÁO CÁO KẾT QUẢ IMPORT HOÀN TẤT:');
  console.log(`- Tổng địa điểm mục tiêu: ${targets.length}`);
  console.log(`- Đã bỏ qua do đã có ảnh Cloudinary: ${skippedAlreadyHas}`);
  console.log(`- Đã nạp thành công mới: ${successCount}`);
  console.log(`- Thất bại / Link hỏng: ${failedCount}`);

  const totalPhotosNow = await prisma.placePhoto.count();
  const placesWithPhotosNow = await prisma.placeCache.count({ where: { photos: { some: {} } } });
  console.log(`- Tổng số ảnh trong DB hiện tại: ${totalPhotosNow}`);
  console.log(`- Tổng số địa điểm ĐÃ CÓ ẢNH trong DB: ${placesWithPhotosNow}`);
  console.log('=============================================\n');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
