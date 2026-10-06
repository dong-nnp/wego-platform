import { PrismaClient, PhotoSource } from '@prisma/client';
import { v2 as cloudinary } from 'cloudinary';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { PassThrough } from 'stream';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function uploadToCloudinary(imageUrl: string, folder = 'wego_places'): Promise<string> {
  const res = await fetch(imageUrl, {
    headers: { 'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)' },
  });
  if (!res.ok) {
    throw new Error(`Tải ảnh thất bại: HTTP status ${res.status}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        transformation: {
          quality: 'auto',
          fetch_format: 'auto',
          flags: 'strip_profile',
        },
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          return reject(error || new Error('Không nhận được secure_url từ Cloudinary'));
        }
        resolve(result.secure_url);
      },
    );

    const bufferStream = new PassThrough();
    bufferStream.end(buffer);
    bufferStream.pipe(uploadStream);
  });
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');

  console.log(`====================================================`);
  console.log(`☕ GIAI ĐOẠN 4: NHẬP ẢNH ỨNG VIÊN ĐÃ XÁC NHẬN ĐỊA CHỈ`);
  console.log(`- Chế độ: ${isDryRun ? 'DRY-RUN (chỉ kiểm tra)' : 'THỰC THI (Upload & Lưu DB)'}`);
  console.log(`====================================================\n`);

  const candidatesPath = path.resolve(__dirname, '../wego-place-photo-candidates.json');
  if (!fs.existsSync(candidatesPath)) {
    console.error('❌ Không tìm thấy file wego-place-photo-candidates.json');
    return;
  }

  const rawData = fs.readFileSync(candidatesPath, 'utf8');
  const data = JSON.parse(rawData);

  // Lọc các địa điểm có candidate đạt chuẩn SOURCE_ADDRESS_CONFIRMED
  const confirmedPlaces = data.places.filter(
    (p: any) =>
      p.status === 'SOURCE_ADDRESS_CONFIRMED' ||
      p.candidates?.some((c: any) => c.status === 'SOURCE_ADDRESS_CONFIRMED'),
  );

  console.log(`🔍 Tìm thấy ${confirmedPlaces.length} địa điểm có nhãn SOURCE_ADDRESS_CONFIRMED.\n`);

  let successCount = 0;
  let skipCount = 0;
  let failCount = 0;

  for (const place of confirmedPlaces) {
    // 1. Kiểm tra địa điểm trong database
    const dbPlace = await prisma.placeCache.findFirst({
      where: {
        name: { equals: place.name, mode: 'insensitive' },
      },
      include: {
        photos: true,
      },
    });

    if (!dbPlace) {
      console.log(`⚪ "${place.name}" → Không tìm thấy trong DB PlaceCache.`);
      skipCount++;
      continue;
    }

    if (dbPlace.photos.length > 0) {
      console.log(`⏩ "${place.name}" (ID #${dbPlace.id}) → Đã có ảnh (${dbPlace.photos.length} ảnh). Bỏ qua.`);
      skipCount++;
      continue;
    }

    // 2. Lấy candidate confirmed
    const validCandidate = place.candidates?.find(
      (c: any) => c.status === 'SOURCE_ADDRESS_CONFIRMED' && c.imageUrl,
    );

    if (!validCandidate) {
      console.log(`⚪ "${place.name}" → Không có candidate hợp lệ.`);
      skipCount++;
      continue;
    }

    console.log(`🎯 "${place.name}" (ID #${dbPlace.id})`);
    console.log(`   - Địa chỉ: ${place.formattedAddress}`);
    console.log(`   - Ảnh nguồn: ${validCandidate.imageUrl.substring(0, 80)}...`);
    console.log(`   - Bản quyền: ${validCandidate.rightsStatus || 'N/A'}`);

    if (isDryRun) {
      console.log(`   [DRY-RUN] Sẽ upload và liên kết với PlaceCache #${dbPlace.id}\n`);
      continue;
    }

    try {
      console.log(`   ⏳ Đang tải và upload lên Cloudinary...`);
      const cloudinaryUrl = await uploadToCloudinary(validCandidate.imageUrl, 'wego_places');

      await prisma.placePhoto.create({
        data: {
          placeCacheId: dbPlace.id,
          url: cloudinaryUrl,
          source: PhotoSource.SEED_WIKIMEDIA,
          isPrimary: true,
          isIllustrative: true,
        },
      });

      console.log(`   ✅ Thành công: ${cloudinaryUrl}\n`);
      successCount++;
    } catch (err: any) {
      console.error(`   ❌ Lỗi: ${err?.message || err}\n`);
      failCount++;
    }
  }

  console.log(`====================================================`);
  console.log(`📊 TỔNG KẾT GIAI ĐOẠN 4:`);
  console.log(`- Đã lưu vào DB thành công: ${successCount}`);
  console.log(`- Bỏ qua (đã có ảnh / không tìm thấy): ${skipCount}`);
  console.log(`- Thất bại: ${failCount}`);
  console.log(`====================================================`);
}

main()
  .catch((err) => console.error('Lỗi nghiêm trọng:', err))
  .finally(() => prisma.$disconnect());
