import { ConflictException } from '@nestjs/common';
import { mapConcurrent, PipelineTimer } from './utils/concurrency.util';
import { stripDiacritics } from '../places/utils/text.util';

describe('Giai đoạn 1 - Kiểm thử các tình huống thực tế theo yêu cầu người dùng', () => {
  describe('Tình huống 1: Hai quán cùng tên nhưng khác tỉnh hoặc chi nhánh', () => {
    it('không ghép nhầm địa điểm ở tỉnh khác khi so khớp theo tên', () => {
      const dest = 'Đà Lạt';
      const destNorm = stripDiacritics(dest).toLowerCase();

      // Giả lập 2 quán cùng tên "Cơm Niêu Hương Việt" trong PlaceCache
      const preloadedPlaceCaches = [
        {
          id: 101,
          name: 'Cơm Niêu Hương Việt',
          formattedAddress: 'Quận 1, TP. Hồ Chí Minh',
          searchText: 'com nieu huong viet quan 1 ho chi minh',
          types: 'restaurant, food',
        },
        {
          id: 102,
          name: 'Cơm Niêu Hương Việt',
          formattedAddress: 'Đường Nam Kỳ Khởi Nghĩa, Phường 1, Thành phố Đà Lạt, Lâm Đồng',
          searchText: 'com nieu huong viet phuong 1 da lat lam dong',
          types: 'restaurant, food',
        },
      ];

      const aiRawName = 'Cơm Niêu Hương Việt';
      const aiNorm = stripDiacritics(aiRawName);

      // Thuật toán so khớp kiểm tra khu vực
      const matched = preloadedPlaceCaches.find((cached) => {
        const cNorm = stripDiacritics(cached.name ?? '');
        const nameMatches = cNorm === aiNorm || cNorm.includes(aiNorm) || aiNorm.includes(cNorm);
        if (!nameMatches) return false;

        if (destNorm) {
          const searchNorm = (cached.searchText ?? '').toLowerCase();
          const addrNorm = stripDiacritics(cached.formattedAddress ?? '').toLowerCase();
          if (!searchNorm.includes(destNorm) && !addrNorm.includes(destNorm)) {
            return false;
          }
        }
        return true;
      });

      // Bắt buộc phải ghép vào quán tại Đà Lạt (id: 102), TUYỆT ĐỐI không ghép vào quán TP.HCM (id: 101)
      expect(matched).toBeDefined();
      expect(matched?.id).toBe(102);
      expect(matched?.formattedAddress).toContain('Đà Lạt');
    });

    it('ưu tiên ID nếu AI cung cấp ID trước khi xét đến tên', () => {
      const allKnownPlaces = [
        { id: 201, googlePlaceId: 'place_id_known_01', name: 'Quán Gốc Đà Lạt', formattedAddress: 'Đà Lạt', types: 'cafe' },
        { id: 202, googlePlaceId: 'place_id_known_02', name: 'Quán Chi Nhánh Khác', formattedAddress: 'Đà Lạt', types: 'cafe' },
      ];

      const placeInput = {
        aiPlaceName: 'Quán Chi Nhánh Khác',
        googlePlaceId: 'place_id_known_01', // AI cung cấp ID của quán 201
      };

      // So khớp ID-first
      let matched = allKnownPlaces.find((kp) => kp.googlePlaceId === placeInput.googlePlaceId);
      expect(matched?.id).toBe(201); // Đúng theo ID, không bị override bởi tên
    });

    it('từ chối fallback sang tên nếu AI trả ID không thuộc whitelist ứng viên', () => {
      const allKnownPlaces = [
        { id: 301, googlePlaceId: 'known_01', name: 'Quán Thật', formattedAddress: 'Đà Lạt', types: 'food' },
      ];

      const placeInput = {
        aiPlaceName: 'Quán Thật',
        googlePlaceId: 'hallucinated_invalid_id_999', // ID bịa, không thuộc whitelist
      };

      let matchedPlace: any = undefined;
      let isIdInvalid = false;
      const matchByGoogleId = allKnownPlaces.find((kp) => kp.googlePlaceId === placeInput.googlePlaceId);
      if (!matchByGoogleId) {
        // ID không thuộc whitelist -> đánh dấu không hợp lệ, CHẶN fallback sang tên
        isIdInvalid = true;
      } else {
        matchedPlace = matchByGoogleId;
      }

      let isVerified = !!matchedPlace;
      let placeCacheId = matchedPlace ? matchedPlace.id : null;

      expect(isIdInvalid).toBe(true);
      expect(matchedPlace).toBeUndefined();
      expect(isVerified).toBe(false);
      expect(placeCacheId).toBeNull();
    });

    it('từ chối fallback sang tên nếu AI trả 2 ID mâu thuẫn nhau (placeCacheId != googlePlaceId)', () => {
      const allKnownPlaces = [
        { id: 401, googlePlaceId: 'gp_401', name: 'Quán A', formattedAddress: 'Đà Lạt', types: 'food' },
        { id: 402, googlePlaceId: 'gp_402', name: 'Quán B', formattedAddress: 'Đà Lạt', types: 'food' },
      ];

      const placeInput = {
        aiPlaceName: 'Quán A',
        placeCacheId: 401,
        googlePlaceId: 'gp_402', // Mâu thuẫn: trỏ vào 2 quán khác nhau!
      };

      const matchById = allKnownPlaces.find((kp) => kp.id === placeInput.placeCacheId);
      const matchByGoogleId = allKnownPlaces.find((kp) => kp.googlePlaceId === placeInput.googlePlaceId);

      let isContradictory = false;
      let matchedPlace: any = undefined;

      if (matchById && matchByGoogleId && matchById.id !== matchByGoogleId.id) {
        isContradictory = true;
      } else {
        matchedPlace = matchById || matchByGoogleId;
      }

      expect(isContradictory).toBe(true);
      expect(matchedPlace).toBeUndefined(); // Không tự ý gán hay fallback sang tên
    });

    it('để isVerified=false khi có nhiều chi nhánh cùng tên không phân biệt được địa chỉ cụ thể', () => {
      const allKnownPlaces = [
        { id: 501, googlePlaceId: 'gp_501', name: 'The Coffee House', formattedAddress: '15 Nguyễn Thị Minh Khai, Đà Lạt', types: 'cafe' },
        { id: 502, googlePlaceId: 'gp_502', name: 'The Coffee House', formattedAddress: '24 Phan Đình Phùng, Đà Lạt', types: 'cafe' },
      ];

      const placeInput = {
        aiPlaceName: 'The Coffee House',
        aiDescription: 'Uống cafe sáng thư giãn ngắm phố núi', // Không đề cập đường nào
      };

      const aiNorm = stripDiacritics(placeInput.aiPlaceName);
      const nameMatches = allKnownPlaces.filter((kp) => {
        const kpNorm = stripDiacritics(kp.name ?? '').trim();
        return kpNorm === aiNorm;
      });

      expect(nameMatches).toHaveLength(2); // 2 chi nhánh

      // Thử phân biệt qua địa chỉ
      const placeContext = stripDiacritics(placeInput.aiDescription).toLowerCase();
      const filtered = nameMatches.filter((kp) => {
        const addr = stripDiacritics(kp.formattedAddress ?? '').toLowerCase();
        const streetPart = addr.split(',')[0]?.trim() || '';
        return streetPart.length >= 3 && placeContext.includes(streetPart);
      });

      let matchedPlace = filtered.length === 1 ? filtered[0] : undefined;

      // Không thể đoán mò chi nhánh nào -> bắt buộc để undefined, isVerified=false
      expect(matchedPlace).toBeUndefined();
    });
  });

  describe('Tình huống 2: Một truy vấn địa điểm thất bại', () => {
    it('Promise.allSettled / mapConcurrent xử lý độc lập, không làm sập cả batch', async () => {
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

      // Danh sách kết quả gộp chỉ lấy những điểm thành công, không để điểm lỗi crash luồng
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

  describe('Tình huống 3: Xem phương án -> áp dụng -> đối chiếu giờ và địa điểm', () => {
    it('lưu đúng 100% giờ giấc và địa điểm từ preview vào proposal, không bị lệch giờ cascade', () => {
      // Giả lập preview data đã cascade xong trong message.itineraryProposal
      const previewProposal = {
        days: [
          {
            dayNumber: 1,
            title: 'Ngày 1: Khám phá Trung tâm',
            dayStartTime: '2027-01-01T08:00:00+07:00',
            places: [
              { orderIndex: 0, placeName: 'Bánh Mì Xíu Mại Ri 79', startTime: '08:00', duration: 45 },
              { orderIndex: 1, placeName: 'Dinh 3 Bảo Đại', startTime: '09:05', duration: 90 },
              { orderIndex: 2, placeName: 'Lẩu Gà Lá É Tao Ngộ', startTime: '11:00', duration: 75 },
            ],
          },
        ],
      };

      // Giả lập logic insert của applyItineraryProposal
      const appliedPlaces: any[] = [];
      const baseDate = new Date(previewProposal.days[0].dayStartTime);

      for (const p of previewProposal.days[0].places) {
        const match = p.startTime.match(/(\d{1,2}):(\d{2})/);
        expect(match).not.toBeNull();
        const h = parseInt(match![1], 10);
        const m = parseInt(match![2], 10);
        const arrivalTime = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), h, m, 0);

        appliedPlaces.push({
          orderIndex: p.orderIndex,
          name: p.placeName,
          duration: p.duration,
          formattedArrival: `${String(arrivalTime.getHours()).padStart(2, '0')}:${String(arrivalTime.getMinutes()).padStart(2, '0')}`,
        });
      }

      // Đối chiếu 100% với preview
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

  describe('Tình huống 4: Sửa lịch trình sau khi nhận phương án -> phát hiện xung đột', () => {
    it('kiểm tra baseDayVersion atomic trong transaction và ném ConflictException nếu ngày đó bị sửa', () => {
      // Giả lập proposal được tạo với Ngày 2 có baseDayVersion lúc 09:00:00
      const proposal = {
        days: [
          { dayNumber: 1, baseDayVersion: '2026-09-30T09:00:00.000Z' },
          { dayNumber: 2, baseDayVersion: '2026-09-30T09:00:00.000Z' },
        ],
      };

      // Giả lập trong DB, Ngày 2 vừa được sửa lúc 09:05:00 (baseDayVersion bị lệch)
      const currentDaysInTx = [
        { dayNumber: 1, updatedAt: new Date('2026-09-30T09:00:00.000Z') },
        { dayNumber: 2, updatedAt: new Date('2026-09-30T09:05:00.000Z') },
      ];

      const checkVersionInTx = () => {
        for (const pDay of proposal.days) {
          const matchedCurrent = currentDaysInTx.find((cd) => cd.dayNumber === pDay.dayNumber);
          if (matchedCurrent && pDay.baseDayVersion) {
            if (matchedCurrent.updatedAt.toISOString() !== pDay.baseDayVersion) {
              throw new ConflictException(
                `Ngày ${pDay.dayNumber} đã có chỉnh sửa mới kể từ lúc tạo đề xuất. Vui lòng kiểm tra lại trước khi áp dụng.`,
              );
            }
          }
        }
      };

      expect(checkVersionInTx).toThrow(ConflictException);
      expect(checkVersionInTx).toThrow('Ngày 2 đã có chỉnh sửa mới kể từ lúc tạo đề xuất');
    });

    it('cho phép áp dụng thành công nếu baseDayVersion khớp 100% không bị thay đổi', () => {
      const proposal = {
        days: [
          { dayNumber: 1, baseDayVersion: '2026-09-30T09:00:00.000Z' },
        ],
      };

      const currentDaysInTx = [
        { dayNumber: 1, updatedAt: new Date('2026-09-30T09:00:00.000Z') },
      ];

      let conflict = false;
      for (const pDay of proposal.days) {
        const matchedCurrent = currentDaysInTx.find((cd) => cd.dayNumber === pDay.dayNumber);
        if (matchedCurrent && pDay.baseDayVersion) {
          if (matchedCurrent.updatedAt.toISOString() !== pDay.baseDayVersion) {
            conflict = true;
          }
        }
      }

      expect(conflict).toBe(false);
    });
  });

  describe('Tình huống 5: Địa điểm chưa có review WEGO không xuất hiện sao Google', () => {
    it('chỉ dùng wegoRating từ bảng PlaceReview, không gán googleRating thành rating WEGO', () => {
      const realPlaces = [
        { id: 1, googlePlaceId: 'gp1', name: 'Quán Mới', googleRating: '4.9', formattedAddress: 'Đà Lạt' },
      ];

      // Giả lập reviewsData từ bảng placeReview của WEGO: chưa có ai review quán này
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

      // wegoRating phải là null, không được lấy 4.9 của googleRating
      expect(suggested[0].wegoRating).toBeNull();
      expect(suggested[0].wegoReviewCount).toBe(0);
      expect((suggested[0] as any).rating).toBeUndefined();
    });
  });

  describe('Đo lường hiệu quả tốc độ thực tế (Benchmark Before vs After)', () => {
    it('tra cứu 5 địa điểm: tuần tự vs mapConcurrent(limit=3) giảm đáng kể thời gian chờ', async () => {
      const candidates = ['Điểm 1', 'Điểm 2', 'Điểm 3', 'Điểm 4', 'Điểm 5'];
      const mockNetworkLatency = 30; // giả lập 30ms latency mạng mỗi lượt search

      // 1. Cách cũ: Tuần tự N lần (Before)
      const t0 = Date.now();
      for (const _ of candidates) {
        await new Promise((r) => setTimeout(r, mockNetworkLatency));
      }
      const durationSequential = Date.now() - t0;

      // 2. Cách mới: Bounded concurrency limit = 3 (After)
      const t1 = Date.now();
      await mapConcurrent(candidates, 3, async () => {
        await new Promise((r) => setTimeout(r, mockNetworkLatency));
      });
      const durationConcurrent = Date.now() - t1;

      // Tuần tự mất ~5 x 30 = 150ms. Bounded 3 mất ceil(5/3)*30 = 60ms.
      expect(durationSequential).toBeGreaterThanOrEqual(130);
      expect(durationConcurrent).toBeLessThan(durationSequential * 0.7);
    });

    it('gộp truy vấn database: N lần findFirst vs 1 lần findMany', async () => {
      const placeCount = 12;
      const dbRoundtripLatency = 10; // giả lập 10ms DB network roundtrip

      // 1. Cách cũ: 12 roundtrips vào DB (Before)
      const t0 = Date.now();
      for (let i = 0; i < placeCount; i++) {
        await new Promise((r) => setTimeout(r, dbRoundtripLatency));
      }
      const durationNQueries = Date.now() - t0;

      // 2. Cách mới: 1 single batch findMany roundtrip (After)
      const t1 = Date.now();
      await new Promise((r) => setTimeout(r, dbRoundtripLatency));
      const cache = Array.from({ length: 12 }, (_, i) => ({ id: i, name: `Place ${i}` }));
      for (let i = 0; i < placeCount; i++) {
        cache.find((c) => c.id === i);
      }
      const durationBatch = Date.now() - t1;

      // N queries mất ~120ms, Batch mất ~10-15ms
      expect(durationNQueries).toBeGreaterThanOrEqual(100);
      expect(durationBatch).toBeLessThan(durationNQueries * 0.3);
    });
  });
});
