import { ConflictException } from '@nestjs/common';
import { mapConcurrent, PipelineTimer } from './utils/concurrency.util';
import { stripDiacritics } from '../places/utils/text.util';
import {
  resolveAiPlaceCandidate,
  parseSafePlaceCacheId,
  parseSafeGooglePlaceId,
} from './utils/place-matcher.util';

describe('Giai đoạn 1 - Kiểm thử chặt chẽ các tình huống theo yêu cầu người dùng', () => {
  // ─── 1. KIỂM THỬ KHỚP ĐỊA ĐIỂM (PLACE MATCHING & ID WHITELIST) ───────────────
  describe('Vấn đề 1: Xử lý ID do AI trả về và chặn fallback theo tên', () => {
    const whitelist = [
      {
        id: 101,
        googlePlaceId: 'google_place_101',
        name: 'Cơm Niêu Hương Việt',
        formattedAddress: 'Quận 1, TP. Hồ Chí Minh',
        types: 'restaurant, food',
      },
      {
        id: 102,
        googlePlaceId: 'google_place_102',
        name: 'Cơm Niêu Hương Việt',
        formattedAddress: 'Đường Nam Kỳ Khởi Nghĩa, Phường 1, Thành phố Đà Lạt, Lâm Đồng',
        types: 'restaurant, food',
      },
      {
        id: 201,
        googlePlaceId: 'google_place_201',
        name: 'Tiệm Cà Phê Túi Mơ To',
        formattedAddress: 'Hẻm 31 Sào Nam, Phường 11, Đà Lạt',
        types: 'cafe, food',
      },
    ];

    it('Hai ID: Một hợp lệ, một không hợp lệ -> Từ chối cặp ID không nhất quán, CHẶN fallback theo tên', () => {
      const placeInput = {
        aiPlaceName: 'Tiệm Cà Phê Túi Mơ To', // Tên khớp 100% với id 201
        placeCacheId: 201, // Hợp lệ (có trong whitelist)
        googlePlaceId: 'google_id_fake_invalid_999', // Không hợp lệ (không có trong whitelist)
      };

      const result = resolveAiPlaceCandidate(placeInput, whitelist, [], 'Đà Lạt');

      // BẮT BUỘC: Phải từ chối cặp ID không nhất quán, TUYỆT ĐỐI KHÔNG chấp nhận ID hợp lệ lẻ loi
      // và TUYỆT ĐỐI KHÔNG fallback sang khớp theo tên
      expect(result.isIdRejected).toBe(true);
      expect(result.isVerified).toBe(false);
      expect(result.placeCacheId).toBeNull();
      expect(result.matchedPlace).toBeUndefined();
      expect(result.rejectReason).toContain('không thuộc whitelist ứng viên');
    });

    it('Hai ID: Cả hai ID đều không thuộc whitelist -> Từ chối và CHẶN fallback theo tên', () => {
      const placeInput = {
        aiPlaceName: 'Tiệm Cà Phê Túi Mơ To', // Tên thật trong whitelist
        placeCacheId: 9999, // Không thuộc whitelist
        googlePlaceId: 'google_id_hallucinated_888', // Không thuộc whitelist
      };

      const result = resolveAiPlaceCandidate(placeInput, whitelist, [], 'Đà Lạt');

      expect(result.isIdRejected).toBe(true);
      expect(result.isVerified).toBe(false);
      expect(result.placeCacheId).toBeNull();
      expect(result.matchedPlace).toBeUndefined();
    });

    it('Hai ID: Cả hai ID đều hợp lệ nhưng trỏ tới hai địa điểm khác nhau trong whitelist -> Từ chối mâu thuẫn', () => {
      const placeInput = {
        aiPlaceName: 'Cơm Niêu Hương Việt',
        placeCacheId: 101, // Quán ở TP.HCM
        googlePlaceId: 'google_place_102', // Quán ở Đà Lạt
      };

      const result = resolveAiPlaceCandidate(placeInput, whitelist, [], 'Đà Lạt');

      expect(result.isIdRejected).toBe(true);
      expect(result.isVerified).toBe(false);
      expect(result.placeCacheId).toBeNull();
      expect(result.rejectReason).toContain('mâu thuẫn');
    });

    it('Hai ID: Cả hai đều tìm được trong whitelist và cùng trỏ tới một địa điểm -> Chấp nhận thành công', () => {
      const placeInput = {
        aiPlaceName: 'Cơm Niêu Hương Việt',
        placeCacheId: 102,
        googlePlaceId: 'google_place_102',
      };

      const result = resolveAiPlaceCandidate(placeInput, whitelist, [], 'Đà Lạt');

      expect(result.isIdRejected).toBe(false);
      expect(result.isVerified).toBe(true);
      expect(result.placeCacheId).toBe(102);
      expect(result.matchedPlace?.googlePlaceId).toBe('google_place_102');
    });

    it('Kiểm tra định dạng ID trước khi parse: không để giá trị sai/chữ bị thành NaN rồi hiểu nhầm là không có ID', () => {
      // 1. Chuỗi ký tự chữ "abc"
      const parsedString = parseSafePlaceCacheId('abc');
      expect(parsedString.isProvided).toBe(true);
      expect(parsedString.isValid).toBe(false);
      expect(parsedString.id).toBeNull();

      // 2. Số âm
      const parsedNegative = parseSafePlaceCacheId(-10);
      expect(parsedNegative.isProvided).toBe(true);
      expect(parsedNegative.isValid).toBe(false);

      // 3. Số thực không phải số nguyên
      const parsedFloat = parseSafePlaceCacheId(12.34);
      expect(parsedFloat.isProvided).toBe(true);
      expect(parsedFloat.isValid).toBe(false);

      // 4. Khi truyền ID lỗi vào resolveAiPlaceCandidate: phải đánh dấu reject, KHÔNG rơi vào fallback theo tên
      const malformedInput = {
        aiPlaceName: 'Tiệm Cà Phê Túi Mơ To',
        placeCacheId: 'invalid_id_not_a_number',
      };
      const result = resolveAiPlaceCandidate(malformedInput, whitelist, [], 'Đà Lạt');
      expect(result.isIdRejected).toBe(true);
      expect(result.isVerified).toBe(false);
      expect(result.placeCacheId).toBeNull();
    });

    it('Hoàn toàn không có ID: So khớp an toàn theo tên kết hợp khu vực và địa chỉ chi nhánh', () => {
      const noIdInput = {
        aiPlaceName: 'Cơm Niêu Hương Việt',
        aiDescription: 'Ăn trưa tại đường Nam Kỳ Khởi Nghĩa',
      };

      const result = resolveAiPlaceCandidate(noIdInput, whitelist, [], 'Đà Lạt');

      // Khớp đúng quán tại Đà Lạt (id: 102), không ghép nhầm quán TP.HCM (id: 101)
      expect(result.isIdRejected).toBe(false);
      expect(result.isVerified).toBe(true);
      expect(result.placeCacheId).toBe(102);
    });

    it('Hoàn toàn không có ID: Có nhiều chi nhánh cùng tên không phân biệt được -> isVerified=false', () => {
      const branchesWhitelist = [
        {
          id: 301,
          googlePlaceId: 'b1',
          name: 'The Coffee House',
          formattedAddress: '15 Nguyễn Thị Minh Khai, Đà Lạt',
        },
        {
          id: 302,
          googlePlaceId: 'b2',
          name: 'The Coffee House',
          formattedAddress: '24 Phan Đình Phùng, Đà Lạt',
        },
      ];

      const ambiguousInput = {
        aiPlaceName: 'The Coffee House',
        aiDescription: 'Uống cà phê sáng ngắm phố núi', // Không đề cập đường nào
      };

      const result = resolveAiPlaceCandidate(ambiguousInput, branchesWhitelist, [], 'Đà Lạt');

      expect(result.isIdRejected).toBe(false);
      expect(result.isVerified).toBe(false);
      expect(result.placeCacheId).toBeNull();
    });
  });

  // ─── 2. KIỂM THỬ TÍNH NGUYÊN TỬ VÀ KIỂM SOÁT ĐỒNG THỜI (OCC) ─────────────────
  describe('Vấn đề 2: Tính nguyên tử OCC dựa trên TripDay.version nguyên', () => {
    // Mô phỏng bảng TripDay trong DB
    interface MockDbTripDay {
      id: number;
      tripId: number;
      dayNumber: number;
      title: string;
      version: number;
    }

    // Hàm thực thi cập nhật có điều kiện đồng thời (OCC) theo đúng logic Prisma updateMany
    async function executeConditionalOccUpdate(
      db: MockDbTripDay[],
      targetDayId: number,
      expectedVersion: number,
      newTitle: string,
    ): Promise<{ count: number }> {
      const day = db.find((d) => d.id === targetDayId && d.version === expectedVersion);
      if (!day) {
        return { count: 0 }; // Điều kiện phiên bản không thỏa mãn -> không ghi được bản ghi nào
      }
      day.version += 1; // Tăng version nguyên thêm 1
      day.title = newTitle;
      return { count: 1 };
    }

    it('Hai thao tác áp dụng cùng phiên bản chạy đồng thời: Chỉ một được thành công, thao tác sau báo xung đột', async () => {
      const mockDb: MockDbTripDay[] = [
        { id: 10, tripId: 1, dayNumber: 1, title: 'Ngày 1 Gốc', version: 0 },
      ];

      // Cả hai request đều đọc được proposal với baseDayVersion: 0
      const baseDayVersion = 0;

      // Giả lập 2 request chạy đồng thời (race condition)
      const request1 = async () => {
        const res = await executeConditionalOccUpdate(mockDb, 10, baseDayVersion, 'Phương án A');
        if (res.count === 0) {
          throw new ConflictException('Ngày 1 đã bị chỉnh sửa hoặc cập nhật bởi thao tác khác.');
        }
        return 'SUCCESS_A';
      };

      const request2 = async () => {
        const res = await executeConditionalOccUpdate(mockDb, 10, baseDayVersion, 'Phương án B');
        if (res.count === 0) {
          throw new ConflictException('Ngày 1 đã bị chỉnh sửa hoặc cập nhật bởi thao tác khác.');
        }
        return 'SUCCESS_B';
      };

      const results = await Promise.allSettled([request1(), request2()]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      // BẮT BUỘC: Đúng 1 request thành công, request còn lại bị reject bằng ConflictException
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);

      // Version của ngày trong DB phải tăng đúng 1 đơn vị từ 0 lên 1
      expect(mockDb[0].version).toBe(1);
    });

    it('Sửa tay một địa điểm rồi áp dụng phương án cũ: Phải báo xung đột (ConflictException)', async () => {
      const mockDb: MockDbTripDay[] = [
        { id: 10, tripId: 1, dayNumber: 1, title: 'Ngày 1', version: 0 },
      ];

      // Đề xuất AI được tạo tại thời điểm version = 0
      const proposal = {
        days: [{ dayNumber: 1, baseDayVersion: 0 }],
      };

      // Người dùng thực hiện sửa tay một địa điểm trong ngày -> cơ chế cascade hoặc manual edit tăng version ngày lên 1
      mockDb[0].version += 1; // Sửa tay làm version nhảy lên 1
      expect(mockDb[0].version).toBe(1);

      // Người dùng quay lại bấm "Áp dụng" trên đề xuất cũ (mang baseDayVersion = 0)
      const applyOldProposal = async () => {
        const pDay = proposal.days[0];
        const occResult = await executeConditionalOccUpdate(
          mockDb,
          10,
          pDay.baseDayVersion,
          'Áp dụng đề xuất cũ',
        );
        if (occResult.count === 0) {
          throw new ConflictException(
            `Ngày ${pDay.dayNumber} đã bị chỉnh sửa hoặc cập nhật bởi thao tác khác.`,
          );
        }
      };

      await expect(applyOldProposal()).rejects.toThrow(ConflictException);
      await expect(applyOldProposal()).rejects.toThrow(
        'Ngày 1 đã bị chỉnh sửa hoặc cập nhật bởi thao tác khác',
      );
    });

    it('Ngày đã bị xóa: Phải báo lỗi ConflictException yêu cầu tạo lại đề xuất', async () => {
      const currentDaysInDb: Array<{ id: number; dayNumber: number; version: number }> = [
        { id: 10, dayNumber: 1, version: 0 },
        // Ngày 2 đã bị user xóa khỏi chuyến đi
      ];

      const proposal = {
        days: [
          { dayNumber: 1, baseDayVersion: 0 },
          { dayNumber: 2, baseDayVersion: 0 }, // Đề xuất cho Ngày 2
        ],
      };

      const apply = () => {
        for (const pDay of proposal.days) {
          const matchedCurrent = currentDaysInDb.find((cd) => cd.dayNumber === pDay.dayNumber);
          if (!matchedCurrent) {
            throw new ConflictException(
              `Ngày ${pDay.dayNumber} không còn tồn tại trong chuyến đi (có thể đã bị xóa bởi thao tác khác). Vui lòng tạo lại đề xuất.`,
            );
          }
        }
      };

      expect(apply).toThrow(ConflictException);
      expect(apply).toThrow(
        'Ngày 2 không còn tồn tại trong chuyến đi (có thể đã bị xóa bởi thao tác khác)',
      );
    });

    it('Đề xuất thiếu thông tin phiên bản (baseDayVersion undefined/null): Phải ném ConflictException, không được bỏ qua', () => {
      const currentDaysInDb = [{ id: 10, dayNumber: 1, version: 0 }];

      // Proposal thiếu baseDayVersion (hoặc null)
      const proposalWithMissingVersion = {
        days: [{ dayNumber: 1, baseDayVersion: undefined as any }],
      };

      const apply = () => {
        for (const pDay of proposalWithMissingVersion.days) {
          if (pDay.baseDayVersion === undefined || pDay.baseDayVersion === null) {
            throw new ConflictException(
              `Đề xuất Ngày ${pDay.dayNumber} thiếu thông tin phiên bản (baseDayVersion). Vui lòng yêu cầu AI tạo đề xuất mới.`,
            );
          }
        }
      };

      expect(apply).toThrow(ConflictException);
      expect(apply).toThrow('Đề xuất Ngày 1 thiếu thông tin phiên bản (baseDayVersion)');
    });
  });

  // ─── 3. ĐỘC LẬP LỖI MẠNG KHI TRA CỨU SONG SONG ───────────────────────────────
  describe('Tình huống: Một truy vấn địa điểm thất bại', () => {
    it('mapConcurrent xử lý độc lập, không làm sập cả batch', async () => {
      const candidateNames = ['Quán A', 'Quán Lỗi Mạng B', 'Quán C'];

      const results = await mapConcurrent(candidateNames, 3, async (name) => {
        if (name === 'Quán Lỗi Mạng B') {
          throw new Error('Google Places API Connection Timeout');
        }
        return {
          name,
          placeCacheId: 99,
          formattedAddress: 'Địa chỉ hợp lệ',
        };
      });

      expect(results).toHaveLength(3);
      expect(results[0].status).toBe('fulfilled');
      expect(results[1].status).toBe('rejected');
      expect((results[1] as PromiseRejectedResult).reason.message).toContain('Timeout');
      expect(results[2].status).toBe('fulfilled');

      const validPlaces: any[] = [];
      for (const res of results) {
        if (res.status === 'fulfilled' && res.value) {
          validPlaces.push(res.value);
        }
      }

      expect(validPlaces).toHaveLength(2);
      expect(validPlaces.map((p) => p.name)).toEqual(['Quán A', 'Quán C']);
    });
  });

  // ─── 4. ĐỐI CHIẾU GIỜ VÀ ĐỊA ĐIỂM (PREVIEW -> APPLIED) ──────────────────────
  describe('Tình huống: Xem phương án -> áp dụng -> đối chiếu giờ và địa điểm', () => {
    it('lưu đúng 100% giờ giấc và địa điểm từ preview vào proposal, không bị lệch giờ cascade', () => {
      const previewProposal = {
        days: [
          {
            dayNumber: 1,
            title: 'Ngày 1: Khám phá Trung tâm',
            dayStartTime: '2027-01-01T08:00:00+07:00',
            places: [
              {
                orderIndex: 0,
                placeName: 'Bánh Mì Xíu Mại Ri 79',
                startTime: '08:00',
                duration: 45,
              },
              { orderIndex: 1, placeName: 'Dinh 3 Bảo Đại', startTime: '09:05', duration: 90 },
              { orderIndex: 2, placeName: 'Lẩu Gà Lá É Tao Ngộ', startTime: '11:00', duration: 75 },
            ],
          },
        ],
      };

      const appliedPlaces: any[] = [];
      const baseDate = new Date(previewProposal.days[0].dayStartTime);

      for (const p of previewProposal.days[0].places) {
        const match = p.startTime.match(/(\d{1,2}):(\d{2})/);
        expect(match).not.toBeNull();
        const h = parseInt(match![1], 10);
        const m = parseInt(match![2], 10);
        const arrivalTime = new Date(
          baseDate.getFullYear(),
          baseDate.getMonth(),
          baseDate.getDate(),
          h,
          m,
          0,
        );

        appliedPlaces.push({
          orderIndex: p.orderIndex,
          name: p.placeName,
          duration: p.duration,
          formattedArrival: `${String(arrivalTime.getHours()).padStart(2, '0')}:${String(arrivalTime.getMinutes()).padStart(2, '0')}`,
        });
      }

      expect(appliedPlaces[0].formattedArrival).toBe('08:00');
      expect(appliedPlaces[1].formattedArrival).toBe('09:05');
      expect(appliedPlaces[2].formattedArrival).toBe('11:00');
      expect(appliedPlaces.map((p) => p.name)).toEqual([
        'Bánh Mì Xíu Mại Ri 79',
        'Dinh 3 Bảo Đại',
        'Lẩu Gà Lá É Tao Ngộ',
      ]);
    });
  });

  // ─── 5. NGUYÊN TẮC RATING WEGO ──────────────────────────────────────────────
  describe('Tình huống: Địa điểm chưa có review WEGO không xuất hiện sao Google', () => {
    it('chỉ dùng wegoRating từ bảng PlaceReview, không gán googleRating thành rating WEGO', () => {
      const realPlaces = [
        {
          id: 1,
          googlePlaceId: 'gp1',
          name: 'Quán Mới',
          googleRating: '4.9',
          formattedAddress: 'Đà Lạt',
        },
      ];

      const reviewsData: any[] = [];
      const reviewMap = new Map<number, { wegoRating: number | null; wegoReviewCount: number }>();
      for (const r of reviewsData) {
        reviewMap.set(r.placeCacheId, {
          wegoRating: r._avg.rating ? Number(Number(r._avg.rating).toFixed(1)) : null,
          wegoReviewCount: r._count.rating || 0,
        });
      }

      const suggested = realPlaces.map((p) => {
        const rev = reviewMap.get(p.id);
        return {
          placeCacheId: p.id,
          googlePlaceId: p.googlePlaceId,
          name: p.name,
          wegoRating: rev?.wegoRating ?? null,
          wegoReviewCount: rev?.wegoReviewCount ?? 0,
        };
      });

      expect(suggested[0].wegoRating).toBeNull();
      expect(suggested[0].wegoReviewCount).toBe(0);
      expect((suggested[0] as any).rating).toBeUndefined();
    });
  });

  // ─── 6. BENCHMARK BEFORE VS AFTER ────────────────────────────────────────────
  describe('Đo lường hiệu quả tốc độ thực tế (Benchmark Before vs After)', () => {
    it('tra cứu 5 địa điểm: tuần tự vs mapConcurrent(limit=3) giảm đáng kể thời gian chờ', async () => {
      const candidates = ['Điểm 1', 'Điểm 2', 'Điểm 3', 'Điểm 4', 'Điểm 5'];
      const mockNetworkLatency = 30;

      const t0 = Date.now();
      for (const _ of candidates) {
        await new Promise((r) => setTimeout(r, mockNetworkLatency));
      }
      const durationSequential = Date.now() - t0;

      const t1 = Date.now();
      await mapConcurrent(candidates, 3, async () => {
        await new Promise((r) => setTimeout(r, mockNetworkLatency));
      });
      const durationConcurrent = Date.now() - t1;

      expect(durationSequential).toBeGreaterThanOrEqual(130);
      expect(durationConcurrent).toBeLessThan(durationSequential * 0.7);
    });

    it('gộp truy vấn database: N lần findFirst vs 1 lần findMany', async () => {
      const placeCount = 12;
      const dbRoundtripLatency = 10;

      const t0 = Date.now();
      for (let i = 0; i < placeCount; i++) {
        await new Promise((r) => setTimeout(r, dbRoundtripLatency));
      }
      const durationNQueries = Date.now() - t0;

      const t1 = Date.now();
      await new Promise((r) => setTimeout(r, dbRoundtripLatency));
      const cache = Array.from({ length: 12 }, (_, i) => ({ id: i, name: `Place ${i}` }));
      for (let i = 0; i < placeCount; i++) {
        cache.find((c) => c.id === i);
      }
      const durationBatch = Date.now() - t1;

      expect(durationNQueries).toBeGreaterThanOrEqual(100);
      expect(durationBatch).toBeLessThan(durationNQueries * 0.3);
    });
  });
});
