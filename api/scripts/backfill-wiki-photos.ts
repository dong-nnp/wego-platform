import { PrismaClient, PhotoSource } from '@prisma/client';
import axios from 'axios';
import { v2 as cloudinary } from 'cloudinary';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { PassThrough } from 'stream';

// Load api/.env
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

// Cấu hình Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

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

async function searchWikiTitle(query: string): Promise<string | null> {
  try {
    const res = await axios.get<[string, string[]]>('https://vi.wikipedia.org/w/api.php', {
      params: {
        action: 'opensearch',
        search: query,
        limit: 5,
        format: 'json',
      },
      headers: { 'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)' },
      timeout: 5000,
    });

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

interface WikiImageResult {
  url: string;
  width: number | null;
  height: number | null;
  title: string;
}

async function findWikiImage(placeName: string): Promise<WikiImageResult | null> {
  const title = await searchWikiTitle(placeName);
  if (!title) return null;

  try {
    const { data } = await axios.get(
      `https://vi.wikipedia.org/w/api.php?action=query&prop=pageimages&titles=${encodeURIComponent(
        title,
      )}&redirects=1&pithumbsize=1600&format=json`,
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

    const imgSrcLower = img.source.toLowerCase();
    if (
      BAD_IMAGE_PATTERNS.some((p) => pageImageName.includes(p)) ||
      BAD_IMAGE_PATTERNS.some((p) => imgSrcLower.includes(p))
    ) {
      return null;
    }

    return {
      url: img.source,
      width: img.width ?? null,
      height: img.height ?? null,
      title,
    };
  } catch {
    return null;
  }
}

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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const limitIdx = args.indexOf('--limit');
  const limit = limitIdx !== -1 && args[limitIdx + 1] ? parseInt(args[limitIdx + 1], 10) : undefined;

  console.log(`====================================================`);
  console.log(`🚀 BẮT ĐẦU QUY TRÌNH BACKFILL ẢNH WIKIPEDIA`);
  console.log(`- Chế độ: ${isDryRun ? 'DRY-RUN (chỉ kiểm tra, không upload)' : 'THỰC THI (Upload & Lưu DB)'}`);
  if (limit) console.log(`- Giới hạn: ${limit} địa điểm`);
  console.log(`====================================================\n`);

  // Lấy danh sách địa điểm chưa có ảnh nào
  const placesWithoutPhoto = await prisma.placeCache.findMany({
    where: {
      photos: {
        none: {},
      },
    },
    select: {
      id: true,
      name: true,
      formattedAddress: true,
    },
    take: limit,
  });

  console.log(`📍 Tìm thấy ${placesWithoutPhoto.length} địa điểm chưa có ảnh.`);
  if (placesWithoutPhoto.length === 0) {
    console.log('✅ Tất cả địa điểm đã có ảnh!');
    return;
  }

  let foundCount = 0;
  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < placesWithoutPhoto.length; i++) {
    const place = placesWithoutPhoto[i];
    const progress = `[${i + 1}/${placesWithoutPhoto.length}]`;

    const wikiImg = await findWikiImage(place.name);

    if (!wikiImg) {
      console.log(`${progress} ⚪ "${place.name}" (ID #${place.id}) → Không có ảnh Wikipedia.`);
      await sleep(200);
      continue;
    }

    foundCount++;
    console.log(
      `${progress} 🟢 "${place.name}" → Khớp trang: "${wikiImg.title}" | URL: ${wikiImg.url.substring(0, 75)}...`,
    );

    if (isDryRun) {
      await sleep(200);
      continue;
    }

    try {
      console.log(`   ⏳ Đang upload lên Cloudinary...`);
      const cloudinaryUrl = await uploadToCloudinary(wikiImg.url, 'wego_places');

      await prisma.placePhoto.create({
        data: {
          placeCacheId: place.id,
          url: cloudinaryUrl,
          source: PhotoSource.SEED_WIKIMEDIA,
          isPrimary: true,
          isIllustrative: true,
          width: wikiImg.width,
          height: wikiImg.height,
        },
      });

      successCount++;
      console.log(`   ✅ Lưu thành công: ${cloudinaryUrl}`);
    } catch (err: any) {
      failCount++;
      console.error(`   ❌ Lỗi upload/lưu: ${err?.message || err}`);
    }

    // Nghỉ nhẹ 300ms giữa các request để thân thiện với Wikipedia và Cloudinary
    await sleep(300);
  }

  console.log(`\n====================================================`);
  console.log(`📊 TỔNG KẾT:`);
  console.log(`- Tổng địa điểm quét: ${placesWithoutPhoto.length}`);
  console.log(`- Tìm thấy ảnh Wiki: ${foundCount}`);
  if (!isDryRun) {
    console.log(`- Đã lưu vào DB thành công: ${successCount}`);
    console.log(`- Thất bại: ${failCount}`);
  }
  console.log(`====================================================`);
}

main()
  .catch((err) => {
    console.error('Lỗi nghiêm trọng:', err);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
