import * as fs from 'fs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const raw = fs.readFileSync('wego-places-verified-photos.json', 'utf-8');
  const data = JSON.parse(raw);

  console.log('Metadata:', {
    totalPlaces: data.totalPlaces,
    verifiedCount: data.verifiedCount,
    needsReviewCount: data.needsReviewCount,
    noImageCount: data.noImageCount,
  });

  const verified = data.places.filter((p: any) => p.status === 'VERIFIED' && p.imageUrl);
  const needsReview = data.places.filter((p: any) => p.status === 'NEEDS_REVIEW' && p.imageUrl);

  console.log(`Verified with imageUrl: ${verified.length}`);
  console.log(`NeedsReview with imageUrl: ${needsReview.length}`);

  // Check matching against PlaceCache in DB
  const dbPlaces = await prisma.placeCache.findMany({
    select: { id: true, name: true, formattedAddress: true, photos: { select: { id: true } } },
  });
  console.log(`DB total PlaceCache: ${dbPlaces.length}`);

  let verifiedMatched = 0;
  let verifiedAlreadyHasPhoto = 0;
  let verifiedNeedsPhoto = 0;

  for (const item of verified) {
    const matched = dbPlaces.find(
      (dp) =>
        dp.name.trim().toLowerCase() === item.name.trim().toLowerCase() ||
        (dp.formattedAddress && item.formattedAddress && dp.formattedAddress.toLowerCase().includes(item.formattedAddress.toLowerCase().slice(0, 20))),
    );
    if (matched) {
      verifiedMatched++;
      if (matched.photos.length > 0) {
        verifiedAlreadyHasPhoto++;
      } else {
        verifiedNeedsPhoto++;
      }
    }
  }

  console.log({
    verifiedMatched,
    verifiedAlreadyHasPhoto,
    verifiedNeedsPhoto,
  });

  // Sample domains
  const domains: Record<string, number> = {};
  for (const item of verified) {
    const domain = item.sourceDomain || 'unknown';
    domains[domain] = (domains[domain] || 0) + 1;
  }
  console.log('Top domains in VERIFIED:', Object.entries(domains).sort((a, b) => b[1] - a[1]).slice(0, 10));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
