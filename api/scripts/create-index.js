const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Creating GIN index on searchText...');
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS place_cache_searchtext_trgm_idx 
    ON "PlaceCache" USING gin ("searchText" gin_trgm_ops);
  `);
  console.log('Index created successfully.');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
