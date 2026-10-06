import * as fs from 'fs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkMapping() {
  const data = JSON.parse(fs.readFileSync('wego-places-verified-photos.json', 'utf-8'));
  const verified = data.places.filter((p: any) => p.status === 'VERIFIED' && p.imageUrl);

  const dbPlaces = await prisma.placeCache.findMany({
    select: { id: true, name: true, formattedAddress: true, googlePlaceId: true },
  });

  console.log(`Total verified with imageUrl: ${verified.length}`);
  console.log(`Total DB places: ${dbPlaces.length}`);

  const matchedMap = new Map<number, { place: any; photo: any }>();
  let addressExactMatches = 0;
  let nameAndAddressMatches = 0;
  let nameOnlyMatches = 0;

  for (const item of verified) {
    // 1. Exact match by formattedAddress
    let found = dbPlaces.find(
      (dp) => dp.formattedAddress && item.formattedAddress && dp.formattedAddress.trim() === item.formattedAddress.trim(),
    );
    if (found) {
      addressExactMatches++;
    } else {
      // 2. Name + Address prefix
      found = dbPlaces.find(
        (dp) =>
          dp.name.trim().toLowerCase() === item.name.trim().toLowerCase() &&
          dp.formattedAddress &&
          item.formattedAddress &&
          dp.formattedAddress.toLowerCase().includes(item.formattedAddress.toLowerCase().slice(0, 15)),
      );
      if (found) {
        nameAndAddressMatches++;
      } else {
        // 3. Name only match
        found = dbPlaces.find((dp) => dp.name.trim().toLowerCase() === item.name.trim().toLowerCase());
        if (found) {
          nameOnlyMatches++;
        }
      }
    }

    if (found && !matchedMap.has(found.id)) {
      matchedMap.set(found.id, { place: found, photo: item });
    }
  }

  console.log({
    addressExactMatches,
    nameAndAddressMatches,
    nameOnlyMatches,
    uniqueDbPlacesMatched: matchedMap.size,
  });

  const sampleEntries = Array.from(matchedMap.values()).slice(0, 10);
  for (const e of sampleEntries) {
    console.log(`Place #${e.place.id}: [${e.place.name}] [${e.place.formattedAddress?.slice(0, 35)}] --> ${e.photo.imageUrl.slice(0, 70)}`);
  }
}

checkMapping().finally(() => prisma.$disconnect());
