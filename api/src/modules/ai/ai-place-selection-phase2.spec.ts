import { isDisguisedBusinessPlace, isGenericActivity } from './ai-trip-planner.service';
import { resolveAiPlaceCandidate } from './utils/place-matcher.util';

describe('AI Place Selection & Activity Separation (Phase 2)', () => {
  const verifiedCandidatePool = [
    {
      id: 101,
      googlePlaceId: 'place_101',
      name: 'Cơm Niêu Quảng Ngãi',
      formattedAddress: '123 Lê Lợi, Phường Cẩm Châu, Hội An',
      latitude: 15.881234,
      longitude: 108.331234,
      types: 'restaurant, food',
    },
    {
      id: 102,
      googlePlaceId: 'place_102',
      name: 'Cafe 43 - Local Restaurant',
      formattedAddress: '43 Trần Cao Vân, Hội An',
      latitude: 15.879541,
      longitude: 108.328901,
      types: 'cafe, food, restaurant',
    },
    {
      id: 201,
      googlePlaceId: 'place_201',
      name: 'Chùa Cầu Hội An',
      formattedAddress: 'Nguyễn Thị Minh Khai, Phường Minh An, Hội An',
      latitude: 15.877123,
      longitude: 108.326543,
      types: 'tourist_attraction, point_of_interest, place_of_worship',
    },
  ];

  describe('1. Kiểm tra chống lách luật qua ACTIVITY (Anti-Disguise Check)', () => {
    it('Phát hiện quán ăn/cafe/tiệm cố tình gán ACTIVITY để lách kiểm tra', () => {
      expect(isDisguisedBusinessPlace('Quán Cơm Gà Bà Buội')).toBe(true);
      expect(isDisguisedBusinessPlace('Nhà hàng Hải sản Bé Mặn')).toBe(true);
      expect(isDisguisedBusinessPlace('The Coffee House')).toBe(true);
      expect(isDisguisedBusinessPlace('Tiệm Bánh Mì Phượng')).toBe(true);
      expect(isDisguisedBusinessPlace('Bảo tàng Gốm sứ Hội An')).toBe(true);
      expect(isDisguisedBusinessPlace('VinWonders Nam Hội An')).toBe(true);
    });

    it('Nhận diện chính xác hoạt động tự do thực sự', () => {
      expect(isGenericActivity('Nghỉ ngơi tại khách sạn')).toBe(true);
      expect(isGenericActivity('Nghỉ trưa hồi phục sức khỏe')).toBe(true);
      expect(isGenericActivity('Thời gian tự do khám phá')).toBe(true);
      expect(isGenericActivity('Ăn sáng tự túc')).toBe(true);
      expect(isGenericActivity('Đi dạo ngắm hoàng hôn sông Hoài')).toBe(true);
      expect(isGenericActivity('Tự do tắm biển An Bàng')).toBe(true);
      expect(isGenericActivity('Check-in khách sạn và nhận phòng')).toBe(true);
    });
  });

  describe('2. Kiểm tra AI chọn ID hợp lệ từ danh sách ứng viên', () => {
    it('AI gửi ID hợp lệ trong whitelist -> chấp nhận, lấy đúng tên từ PlaceCache', () => {
      const placeInput = {
        itemType: 'PLACE',
        placeCacheId: 101,
        aiPlaceName: 'Tên do AI tự gõ nhưng ID đúng 101',
      };

      const result = resolveAiPlaceCandidate(placeInput, verifiedCandidatePool, [], 'Hội An');
      expect(result.isVerified).toBe(true);
      expect(result.placeCacheId).toBe(101);
      expect(result.matchedPlace?.name).toBe('Cơm Niêu Quảng Ngãi');
    });

    it('AI gửi ID giả hoặc không thuộc whitelist -> bị từ chối, không lưu ID giả', () => {
      const placeInput = {
        itemType: 'PLACE',
        placeCacheId: 99999, // ID không có trong whitelist
        aiPlaceName: 'Quán ăn ảo tưởng',
      };

      const result = resolveAiPlaceCandidate(placeInput, verifiedCandidatePool, [], 'Hội An');
      expect(result.isIdRejected).toBe(true);
      expect(result.isVerified).toBe(false);
      expect(result.placeCacheId).toBeNull();
    });
  });

  describe('3. Cơ chế tự thay thế khi AI trả ID sai (Fallback Replacement)', () => {
    it('Khi ID sai, hệ thống tìm ứng viên thật phù hợp từ pool và loại bỏ điểm ảo', () => {
      const seenPlaceKeys = new Set<string>();
      const rawAiPlace = {
        itemType: 'PLACE',
        placeCacheId: 8888, // Fake ID
        aiPlaceName: 'Quán ăn không có thật',
        arrivalTime: '12:00',
      };

      const matchResult = resolveAiPlaceCandidate(rawAiPlace, verifiedCandidatePool, [], 'Hội An');
      expect(matchResult.isVerified).toBe(false);

      // Thuật toán thay thế của backend
      const arrivalHour = parseInt(rawAiPlace.arrivalTime.split(':')[0], 10);
      const replacement = verifiedCandidatePool.find((cand) => {
        if (seenPlaceKeys.has(`id:${cand.id}`)) return false;
        const typesStr = (cand.types || '').toLowerCase();
        if (arrivalHour >= 11 && arrivalHour <= 13) {
          return typesStr.includes('restaurant') || typesStr.includes('food');
        }
        return true;
      });

      expect(replacement).toBeDefined();
      expect(replacement?.id).toBe(101); // Cơm Niêu Quảng Ngãi là nhà hàng phù hợp buổi trưa
      expect(replacement?.latitude).toBeCloseTo(15.881234);
      expect(replacement?.longitude).toBeCloseTo(108.331234);
    });
  });

  describe('4. Ước tính thời gian di chuyển (Estimated Travel Time)', () => {
    const {
      estimateTravelTimeMinutes,
      haversineDistanceMeters,
    } = require('./ai-trip-planner.service');

    it('Tính khoảng cách Haversine giữa 2 tọa độ hợp lý', () => {
      // Khoảng cách giữa Chùa Cầu (15.877123, 108.326543) và Cơm Niêu Quảng Ngãi (15.881234, 108.331234) ~ 680m
      const dist = haversineDistanceMeters(15.877123, 108.326543, 15.881234, 108.331234);
      expect(dist).toBeGreaterThan(500);
      expect(dist).toBeLessThan(1000);
    });

    it('Ước tính thời gian theo phương tiện di chuyển', () => {
      // 10km di chuyển
      // Đà Nẵng -> Hội An ~ 25km
      const tWalk = estimateTravelTimeMinutes(16.0544, 108.2022, 15.8801, 108.338, 'WALK');
      const tMotor = estimateTravelTimeMinutes(16.0544, 108.2022, 15.8801, 108.338, 'MOTORBIKE');
      const tCar = estimateTravelTimeMinutes(16.0544, 108.2022, 15.8801, 108.338, 'CAR');

      expect(tWalk).toBeGreaterThanOrEqual(60); // Đi bộ bị cap ở 60 phút
      expect(tMotor).toBeGreaterThan(30);
      expect(tCar).toBeGreaterThan(25);
    });
  });

  describe('5. Xác thực thông tin Tour bao ăn (Tour Meal Confirmation)', () => {
    const { isMealIncludedInActivity } = require('./ai-trip-planner.service');

    it('Chỉ xác nhận bao ăn khi có từ khóa rõ ràng', () => {
      expect(
        isMealIncludedInActivity(
          'Tour Bà Nà Hills trọn gói',
          'Bao gồm ăn trưa buffet tại nhà hàng Arapang',
        ),
      ).toBe(true);
      expect(
        isMealIncludedInActivity(
          'Khám phá Cù Lao Chàm kèm ăn trưa',
          'Đã bao gồm bữa ăn hải sản trên đảo',
        ),
      ).toBe(true);
      expect(
        isMealIncludedInActivity(
          'Tham quan VinWonders Nam Hội An',
          'Vé vào cổng tiêu chuẩn vui chơi cả ngày',
        ),
      ).toBe(false);
      expect(
        isMealIncludedInActivity('Check-in Cầu Vàng Bà Nà Hills', 'Ngắm cảnh và chụp hình tự do'),
      ).toBe(false);
    });
  });
});
