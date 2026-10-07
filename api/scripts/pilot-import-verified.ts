import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { PrismaClient, PhotoSource } from '@prisma/client';
import { v2 as cloudinary } from 'cloudinary';
import axios from 'axios';
import { PassThrough } from 'stream';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

// Cloudinary config from env
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function uploadToCloudinary(buffer: Buffer, folder = 'wego_places'): Promise<string> {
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
      (err, result) => {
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

async function runPilot() {
  const data = JSON.parse(fs.readFileSync('wego-places-verified-photos.json', 'utf-8'));
  const verified = data.places.filter((p: any) => p.status === 'VERIFIED' && p.imageUrl);

  const dbPlaces = await prisma.placeCache.findMany({
    select: { id: true, name: true, formattedAddress: true, photos: { select: { id: true, isPrimary: true } } },
  });

  const targetItems = [];
  for (const item of verified) {
    const found = dbPlaces.find(
      (dp) => dp.formattedAddress && item.formattedAddress && dp.formattedAddress.trim() === item.formattedAddress.trim(),
    );
    if (found && found.photos.length === 0) {
      targetItems.push({ item, place: found });
      if (targetItems.length >= 3) break;
    }
  }

  console.log(`Found ${targetItems.length} pilot candidates without photos:`);
  for (const { item, place } of targetItems) {
    console.log(`Testing [${place.name}] (${item.imageUrl.slice(0, 60)})...`);
    try {
      const res = await axios.get(item.imageUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          'Referer': item.sourceUrl || item.imageUrl,
        },
        timeout: 8000,
        responseType: 'arraybuffer',
      });
      const buffer = Buffer.from(res.data);
      console.log(`Downloaded ${buffer.length} bytes. Uploading to Cloudinary...`);
      const cdnUrl = await uploadToCloudinary(buffer);
      console.log(`Cloudinary OK: ${cdnUrl}`);

      const created = await prisma.placePhoto.create({
        data: {
          placeCacheId: place.id,
          url: cdnUrl,
          source: PhotoSource.USER_UPLOAD,
          isPrimary: true,
          isIllustrative: true,
        },
      });
      console.log(`Saved PlacePhoto #${created.id} for place #${place.id} (${place.name})\n`);
    } catch (err: any) {
      console.error(`Failed for [${place.name}]:`, err.message);
    }
  }
}

runPilot().finally(() => prisma.$disconnect());
