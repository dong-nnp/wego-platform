import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  await prisma.user.update({
    where: { id: 3 },
    data: { remainingTrips: 100 },
  });
  console.log('✅ Cập nhật thành công: User 3 đã có 100 lượt tạo trip!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
