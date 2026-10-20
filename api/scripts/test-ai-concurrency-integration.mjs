import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const AI_ADMISSION_LOCK_ID = BigInt(7429101);
const MAX_ADMISSION_ATTEMPTS = 5;
const MAX_GLOBAL_CONCURRENT_AI_TRIPS = 10;

async function attemptAdmission(userId, testRunId) {
  for (let attempt = 1; attempt <= MAX_ADMISSION_ATTEMPTS; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          // 1. Non-blocking advisory lock on real Postgres
          const rows = await tx.$queryRaw`
            SELECT pg_try_advisory_xact_lock(${AI_ADMISSION_LOCK_ID}::bigint) AS acquired
          `;

          const acquired = rows?.[0]?.acquired ?? false;
          if (!acquired) {
            throw new Error('LOCK_CONTENTION');
          }

          // 2. In-flight check theo user: kiểm tra trạng thái thực tế GENERATING
          const existingGeneratingTrip = await tx.trip.findFirst({
            where: {
              userId,
              status: 'GENERATING',
            },
          });
          if (existingGeneratingTrip) {
            return { success: false, reason: 'USER_IN_FLIGHT_CONFLICT' };
          }

          // 3. Global active jobs count: đếm trạng thái thực tế GENERATING
          const globalActiveJobs = await tx.trip.count({
            where: {
              status: 'GENERATING',
            },
          });

          if (globalActiveJobs >= MAX_GLOBAL_CONCURRENT_AI_TRIPS) {
            return { success: false, reason: 'SYSTEM_AI_BUSY', activeJobs: globalActiveJobs };
          }

          // 4. Trừ credit nguyên tử
          const creditResult = await tx.user.updateMany({
            where: { id: userId, remainingTrips: { gte: 1 } },
            data: { remainingTrips: { decrement: 1 } },
          });
          if (creditResult.count === 0) {
            return { success: false, reason: 'INSUFFICIENT_CREDIT' };
          }

          // 5. Tạo trip GENERATING
          const trip = await tx.trip.create({
            data: {
              userId,
              title: `[Test Load ${testRunId}] Chuyến đi test`,
              status: 'GENERATING',
              description: JSON.stringify({ testRunId }),
            },
          });

          return { success: true, tripId: trip.id, activeJobsWhenCreated: globalActiveJobs };
        },
        { maxWait: 2000, timeout: 5000 },
      );
    } catch (err) {
      if (err?.message === 'LOCK_CONTENTION') {
        if (attempt < MAX_ADMISSION_ATTEMPTS) {
          await new Promise((res) => setTimeout(res, 40 * attempt + Math.floor(Math.random() * 40)));
          continue;
        }
        return { success: false, reason: 'AI_ADMISSION_BUSY' };
      }
      return { success: false, reason: err.message };
    }
  }
}

async function runTest() {
  console.log('--- BẮT ĐẦU INTEGRATION TEST CONCURRENCY TRÊN POSTGRESQL THẬT ---');

  // Tìm 1 user có sẵn trong DB để làm test subject
  const user = await prisma.user.findFirst();
  if (!user) {
    console.error('Không tìm thấy user nào trong database!');
    return;
  }

  // Backup credit ban đầu và top-up đủ credit cho 30 request
  const originalCredit = user.remainingTrips;
  await prisma.user.update({
    where: { id: user.id },
    data: { remainingTrips: 100 },
  });

  const testRunId = `run_${Date.now()}`;
  console.log(`User ID: ${user.id}, Run ID: ${testRunId}`);

  // Test 1: Bắn 30 request ĐỒNG THỜI CÙNG 1 LÚC từ cùng 1 user (Kịch bản spam/double-tap dữ dội)
  console.log('\n[Kịch bản 1] Bắn 30 request đồng thời từ 1 user (Test Double-tap / Race Condition)...');
  const userRequests = Array.from({ length: 30 }).map(() => attemptAdmission(user.id, testRunId));
  const results1 = await Promise.all(userRequests);

  const succeeded1 = results1.filter((r) => r.success);
  const userConflicts1 = results1.filter((r) => r.reason === 'USER_IN_FLIGHT_CONFLICT');
  const admissionBusy1 = results1.filter((r) => r.reason === 'AI_ADMISSION_BUSY');

  console.log(`- Kết quả 30 request từ 1 user:`);
  console.log(`  + Thành công (Được cấp slot): ${succeeded1.length} (KỲ VỌNG: CHÍNH XÁC 1)`);
  console.log(`  + Chặn bởi User in-flight lock: ${userConflicts1.length}`);
  console.log(`  + Chặn bởi Admission busy: ${admissionBusy1.length}`);

  if (succeeded1.length !== 1) {
    throw new Error(`THẤT BẠI: Có ${succeeded1.length} trip được tạo từ 1 user, kỳ vọng là 1!`);
  }
  console.log('✅ KỊCH BẢN 1 ĐẠT: Chỉ đúng 1 request được tạo, chống double-tap 100%!');

  // Dọn dẹp trip của kịch bản 1
  await prisma.trip.deleteMany({
    where: { title: { contains: testRunId } },
  });

  // Test 2: Bắn 30 request ĐỒNG THỜI từ 30 user IDs KHÁC NHAU (Kịch bản 30 người dùng cùng lúc trên nhiều replica)
  console.log('\n[Kịch bản 2] Bắn 30 request đồng thời từ 30 user IDs giả lập (Test Concurrency Cap <= 10)...');

  // Lấy hoặc tạo 15 user test (hoặc cập nhật 15 user đầu có đủ credit)
  const users = await prisma.user.findMany({ take: 20 });
  const userIds = users.map((u) => u.id);

  // Đảm bảo các user này có đủ credit
  await prisma.user.updateMany({
    where: { id: { in: userIds } },
    data: { remainingTrips: 10 },
  });

  // Tạo mảng 30 request từ danh sách userIds (mỗi user gửi 1-2 request đồng thời)
  const multiUserRequests = [];
  for (let i = 0; i < 30; i++) {
    const uid = userIds[i % userIds.length];
    multiUserRequests.push(attemptAdmission(uid, `${testRunId}_multi_${i}`));
  }

  const results2 = await Promise.all(multiUserRequests);

  const succeeded2 = results2.filter((r) => r.success);
  const sysBusy2 = results2.filter((r) => r.reason === 'SYSTEM_AI_BUSY');
  const admBusy2 = results2.filter((r) => r.reason === 'AI_ADMISSION_BUSY');
  const userConf2 = results2.filter((r) => r.reason === 'USER_IN_FLIGHT_CONFLICT');

  console.log(`- Kết quả 30 request đa người dùng đồng thời:`);
  console.log(`  + Thành công (Được cấp slot): ${succeeded2.length} (KỲ VỌNG: <= 10)`);
  console.log(`  + Chặn vì hệ thống quá tải (SYSTEM_AI_BUSY): ${sysBusy2.length}`);
  console.log(`  + Chặn vì đang tranh chấp khóa (AI_ADMISSION_BUSY): ${admBusy2.length}`);
  console.log(`  + Chặn vì cùng user gửi lặp (USER_IN_FLIGHT): ${userConf2.length}`);

  if (succeeded2.length > MAX_GLOBAL_CONCURRENT_AI_TRIPS) {
    throw new Error(`THẤT BẠI: Vượt quá giới hạn tối đa! Đã tạo ${succeeded2.length} > ${MAX_GLOBAL_CONCURRENT_AI_TRIPS}`);
  }
  console.log(`✅ KỊCH BẢN 2 ĐẠT: Số job được cấp là ${succeeded2.length} (tuyệt đối không vượt quá ${MAX_GLOBAL_CONCURRENT_AI_TRIPS})!`);

  // Dọn dẹp trip của kịch bản 2
  await prisma.trip.deleteMany({
    where: { title: { contains: testRunId } },
  });

  // Test 3: Bão hòa 10 slot và kiểm tra chặn 100% không cho vượt quá 10 slot + không trừ credit
  console.log('\n[Kịch bản 3] Kiểm tra khi đã có đúng 10 slot GENERATING (Bảo vệ chặn tuyệt đối & không trừ credit)...');
  
  // Seed đúng 10 trip GENERATING
  const dummyTrips = [];
  for (let i = 0; i < 10; i++) {
    dummyTrips.push({
      userId: userIds[i % userIds.length],
      title: `[Test Load ${testRunId}_seed_${i}] Chuyến đi bão hòa`,
      status: 'GENERATING',
      description: JSON.stringify({ testRunId }),
    });
  }
  await prisma.trip.createMany({ data: dummyTrips });

  const activeCountBefore = await prisma.trip.count({ where: { status: 'GENERATING' } });
  console.log(`- Đã khởi tạo trạng thái bão hòa: ${activeCountBefore} jobs GENERATING trong DB.`);

  // Lấy credit hiện tại của user test để kiểm tra bảo toàn credit
  const testUserBefore = await prisma.user.findUnique({ where: { id: user.id } });
  const creditBeforeScenario3 = testUserBefore.remainingTrips;

  // Bắn 10 request từ các user khác nhau khi hệ thống đã bão hòa
  const saturatedRequests = Array.from({ length: 10 }).map((_, idx) =>
    attemptAdmission(userIds[idx % userIds.length], `${testRunId}_sat_${idx}`),
  );
  const results3 = await Promise.all(saturatedRequests);

  const succeeded3 = results3.filter((r) => r.success);
  const sysBusy3 = results3.filter((r) => r.reason === 'SYSTEM_AI_BUSY');
  const admBusy3 = results3.filter((r) => r.reason === 'AI_ADMISSION_BUSY');

  console.log(`- Kết quả khi hệ thống đã đạt 10 jobs GENERATING:`);
  console.log(`  + Thành công (Được cấp slot): ${succeeded3.length} (KỲ VỌNG: CHÍNH XÁC 0)`);
  console.log(`  + Bị từ chối vì quá tải (SYSTEM_AI_BUSY): ${sysBusy3.length}`);
  console.log(`  + Bị từ chối vì lock busy (AI_ADMISSION_BUSY): ${admBusy3.length}`);

  if (succeeded3.length !== 0) {
    throw new Error(`THẤT BẠI: Vượt quá giới hạn! Đã cấp thêm ${succeeded3.length} slot khi đang có 10 jobs!`);
  }

  // Kiểm tra số lượng job GENERATING vẫn không tăng
  const activeCountAfter = await prisma.trip.count({ where: { status: 'GENERATING' } });
  console.log(`- Số jobs GENERATING sau khi bắn: ${activeCountAfter} (KỲ VỌNG: giữ nguyên ${activeCountBefore})`);

  // Kiểm tra credit của user test không bị trừ
  const testUserAfter = await prisma.user.findUnique({ where: { id: user.id } });
  if (testUserAfter.remainingTrips !== creditBeforeScenario3) {
    throw new Error(`THẤT BẠI: Credit bị trừ sai khi request bị từ chối! Trước: ${creditBeforeScenario3}, Sau: ${testUserAfter.remainingTrips}`);
  }
  console.log(`- Credit của user được bảo toàn tuyệt đối: ${testUserAfter.remainingTrips}/${creditBeforeScenario3}`);
  console.log('✅ KỊCH BẢN 3 ĐẠT: Tuyệt đối không cho phép vượt quá 10 slot và không trừ credit sai!');

  // Dọn dẹp sạch sẽ
  console.log('\n[Dọn dẹp] Xóa toàn bộ trip test và khôi phục credit...');
  await prisma.trip.deleteMany({
    where: { title: { contains: testRunId } },
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { remainingTrips: originalCredit },
  });

  console.log('🎉 TOÀN BỘ KIỂM THỬ THỰC TẾ TRÊN POSTGRESQL ĐÃ PASS HOÀN HẢO!');
}

runTest()
  .catch((e) => {
    console.error('Lỗi khi chạy integration test:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
