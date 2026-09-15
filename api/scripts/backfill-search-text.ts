import { PrismaClient } from '@prisma/client';
import { stripDiacritics } from '../src/modules/places/utils/text.util';

const prisma = new PrismaClient();

async function main() {
  const all = await prisma.placeCache.findMany({
    select: { id: true, name: true, formattedAddress: true },
  });

  console.log(`Đang backfill ${all.length} record...`);

  let done = 0;
  for (const p of all) {
    await prisma.placeCache.update({
      where: { id: p.id },
      data: { searchText: stripDiacritics(`${p.name} ${p.formattedAddress}`) },
    });
    done++;
    if (done % 50 === 0) console.log(`  ${done}/${all.length}`);
  }

  console.log('Xong.');
}

main().finally(() => prisma.$disconnect());
