const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function inferTagNames(name, types, rating) {
  const t = (types || '').toLowerCase();
  const n = (name || '').toLowerCase();
  const r = rating ? Number(rating) : 0;
  const tags = new Set();

  // chill: cafe, coffee_shop, tea, park, spa, garden
  if (
    t.includes('cafe') ||
    t.includes('coffee') ||
    t.includes('tea') ||
    t.includes('park') ||
    t.includes('garden') ||
    n.includes('cafe') ||
    n.includes('cà phê') ||
    n.includes('tea') ||
    n.includes('chill')
  ) {
    tags.add('chill');
  }

  // study: cafe, coffee, book, library, work
  if (
    t.includes('cafe') ||
    t.includes('coffee') ||
    t.includes('book') ||
    t.includes('library') ||
    n.includes('book') ||
    n.includes('work') ||
    n.includes('study')
  ) {
    tags.add('study');
  }

  // photo: tourist_attraction, viewpoint, museum, photo, cafe with high rating
  if (
    t.includes('tourist_attraction') ||
    t.includes('museum') ||
    t.includes('point_of_interest') ||
    n.includes('view') ||
    n.includes('studio') ||
    r >= 4.5
  ) {
    tags.add('photo');
  }

  // couple: bar, lounge, bistro, romantic, restaurant
  if (
    t.includes('bar') ||
    t.includes('lounge') ||
    t.includes('bistro') ||
    t.includes('restaurant') ||
    r >= 4.6
  ) {
    tags.add('couple');
  }

  // family: restaurant, amusement_park, park, resort
  if (
    t.includes('restaurant') ||
    t.includes('food') ||
    t.includes('park') ||
    t.includes('resort') ||
    t.includes('lodging')
  ) {
    tags.add('family');
  }

  // explore: tourist_attraction, historical_landmark, museum, art_gallery
  if (
    t.includes('tourist_attraction') ||
    t.includes('museum') ||
    t.includes('landmark') ||
    t.includes('church') ||
    t.includes('temple')
  ) {
    tags.add('explore');
  }

  // luxury: rating >= 4.7 or fine dining or resort
  if (
    r >= 4.7 ||
    t.includes('resort') ||
    t.includes('hotel') ||
    n.includes('hotel') ||
    n.includes('resort') ||
    n.includes('luxury')
  ) {
    tags.add('luxury');
  }

  return Array.from(tags);
}

async function main() {
  const dbTags = await prisma.tag.findMany();
  const tagMap = new Map(dbTags.map((t) => [t.name, t.id]));

  const places = await prisma.placeCache.findMany({
    select: {
      id: true,
      name: true,
      types: true,
      googleRating: true,
    },
  });

  console.log(`Analyzing and tagging ${places.length} places...`);

  const records = [];
  for (const p of places) {
    const matchedNames = inferTagNames(p.name, p.types, p.googleRating);
    for (const tagName of matchedNames) {
      const tagId = tagMap.get(tagName);
      if (tagId) {
        records.push({
          placeCacheId: p.id,
          tagId,
        });
      }
    }
  }

  console.log(`Found ${records.length} tags to associate. Inserting in batch...`);
  const result = await prisma.placeTag.createMany({
    data: records,
    skipDuplicates: true,
  });
  console.log(`Successfully inserted ${result.count} new place tags.`);

  const totalPlaceTags = await prisma.placeTag.count();
  console.log(
    `Done! Created ${result.count} tag associations. Total PlaceTag count in DB: ${totalPlaceTags}`,
  );
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
