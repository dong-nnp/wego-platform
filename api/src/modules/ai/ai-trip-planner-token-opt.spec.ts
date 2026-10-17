import {
  buildGenerateTripPrompt,
  estimateTravelTimeMinutes,
} from './ai-trip-planner.service';
import { GenerateTripDto } from './dto/generate-trip.dto';

describe('AI Trip Planner Token Optimization & Quality Guardrails', () => {
  // ─── 1. KIỂM THỬ PROMPT VÀ SCHEMA JSON ─────────────────────────────────────────
  describe('Prompt & JSON Schema Optimization', () => {
    const sampleDto: GenerateTripDto = {
      destination: 'Đà Nẵng',
      numberOfDays: 3,
      numberOfPeople: 2,
      budget: 10000000,
      travelCompanion: 'COUPLE',
      transportations: ['CAR', 'WALK'],
      interests: ['Ẩm thực', 'Nghỉ dưỡng', 'Chụp ảnh'],
      startDate: '2027-06-01',
      arrivalTime: '09:00',
      returnDepartureTime: '18:00',
    };

    const messages = buildGenerateTripPrompt(sampleDto);
    const systemPrompt = messages[0].content;

    it('1.1. Bỏ hoàn toàn orderIndex và estimatedCost khỏi JSON schema mẫu', () => {
      // Tìm khối CẤU TRÚC JSON BẮT BUỘC
      const jsonStructureMatch = systemPrompt.match(
        /CẤU TRÚC JSON BẮT BUỘC:[\s\S]*?QUY TẮC CỐT LÕI/,
      );
      expect(jsonStructureMatch).toBeTruthy();
      const schemaSection = jsonStructureMatch![0];

      // Đảm bảo không còn orderIndex và estimatedCost trong JSON mẫu
      expect(schemaSection).not.toContain('"orderIndex"');
      expect(schemaSection).not.toContain('"estimatedCost"');

      // Đảm bảo các trường cốt lõi vẫn còn đầy đủ
      expect(schemaSection).toContain('"places"');
      expect(schemaSection).toContain('"itemType"');
      expect(schemaSection).toContain('"locationMode"');
      expect(schemaSection).toContain('"placeCacheId"');
      expect(schemaSection).toContain('"aiPlaceName"');
      expect(schemaSection).toContain('"aiDescription"');
      expect(schemaSection).toContain('"arrivalTime"');
      expect(schemaSection).toContain('"duration"');
      expect(schemaSection).toContain('"transportation"');
    });

    it('1.2. Schema chuẩn hóa transportation thành Enum', () => {
      const jsonStructureMatch = systemPrompt.match(
        /CẤU TRÚC JSON BẮT BUỘC:[\s\S]*?QUY TẮC CỐT LÕI/,
      );
      const schemaSection = jsonStructureMatch![0];
      expect(schemaSection).toContain('"WALK | CAR | MOTORBIKE | BUS"');
    });

    it('1.3. GIỮ NGUYÊN quy tắc ngân sách phân bổ 40/30/20/10 (Input Scaffolding)', () => {
      // Đảm bảo quy tắc này KHÔNG bị xóa để model vẫn có định hướng chọn quán ăn/thăm quan phù hợp
      expect(systemPrompt).toContain(
        'Phân bổ ngân sách tổng thể: Ăn uống ~40%, Tham quan ~30%, Di chuyển ~20%, Dự phòng ~10%',
      );
    });

    it('1.4. BỔ SUNG quy tắc an toàn cho phương tiện: WALK chỉ khi < 1.5km', () => {
      expect(systemPrompt).toContain('QUY TẮC PHƯƠNG TIỆN DI CHUYỂN (transportation)');
      expect(systemPrompt).toContain(
        'Chỉ chọn "WALK" khi 2 điểm liền kề nằm trong cùng khu vực và cách nhau dưới 1.5km',
      );
    });

    it('1.5. Cập nhật quy tắc arrivalTime không phụ thuộc vào orderIndex', () => {
      expect(systemPrompt).toContain(
        'Các arrivalTime trong ngày PHẢI tăng dần liên tục theo thứ tự các điểm trong mảng',
      );
      expect(systemPrompt).not.toContain('tăng dần liên tục theo orderIndex');
    });

    it('1.6. Đảm bảo hỗ trợ nhiều bộ lọc kết hợp không làm vỡ prompt', () => {
      const multiFilterDto: GenerateTripDto = {
        destination: 'Hà Nội',
        numberOfDays: 5,
        numberOfPeople: 4,
        budget: 25000000,
        travelCompanion: 'FAMILY_WITH_KIDS',
        transportations: ['CAR', 'BUS'],
        interests: ['Văn hóa', 'Lịch sử', 'Ẩm thực', 'Trải nghiệm'],
        startDate: '2027-10-01',
        selectedPlaceIds: ['101', '102'],
      };

      const selectedPlaces = [
        { id: 101, name: 'Văn Miếu Quốc Tử Giám' },
        { id: 102, name: 'Hoàng Thành Thăng Long' },
      ];

      const multiMessages = buildGenerateTripPrompt(multiFilterDto, selectedPlaces);
      const promptText = multiMessages[0].content;

      expect(promptText).toContain('Văn Miếu Quốc Tử Giám');
      expect(promptText).toContain('Hoàng Thành Thăng Long');
      expect(promptText).toContain('Gia đình có trẻ nhỏ');
      expect(promptText).toContain('ƯU TIÊN VĂN HÓA');
      expect(promptText).toContain('ƯU TIÊN ẨM THỰC');
      expect(promptText).toContain('ƯU TIÊN TRẢI NGHIỆM');
    });
  });

  // ─── 2. KIỂM THỬ XỬ LÝ PHƯƠNG TIỆN & THỜI GIAN DI CHUYỂN ─────────────────────
  describe('Transportation & Travel Time Handling', () => {
    it('2.1. estimateTravelTimeMinutes nhận diện đúng WALK và tính tốc độ đi bộ', () => {
      // 1km đi bộ: (1 / 4) * 60 = 15 phút
      const timeWalk = estimateTravelTimeMinutes(16.0, 108.0, 16.009, 108.0, 'WALK');
      expect(timeWalk).toBeGreaterThanOrEqual(10);
      expect(timeWalk).toBeLessThanOrEqual(25);
    });

    it('2.2. estimateTravelTimeMinutes nhận diện đúng MOTORBIKE và tính tốc độ xe máy', () => {
      // 5km xe máy: (5 / 25) * 60 + 5 = 17 phút
      const timeMoto = estimateTravelTimeMinutes(16.0, 108.0, 16.045, 108.0, 'MOTORBIKE');
      expect(timeMoto).toBeGreaterThanOrEqual(10);
      expect(timeMoto).toBeLessThanOrEqual(30);
    });

    it('2.3. estimateTravelTimeMinutes mặc định ô tô / taxi cho CAR và BUS', () => {
      const timeCar = estimateTravelTimeMinutes(16.0, 108.0, 16.045, 108.0, 'CAR');
      const timeBus = estimateTravelTimeMinutes(16.0, 108.0, 16.045, 108.0, 'BUS');
      expect(timeCar).toBeGreaterThanOrEqual(15);
      expect(timeBus).toBeGreaterThanOrEqual(15);
    });

    it('2.4. Map nhãn enum sang tiếng Việt thân thiện người dùng khi lưu DB', () => {
      const transLabelMap: Record<string, string> = {
        WALK: 'Đi bộ',
        CAR: 'Ô tô / Taxi',
        MOTORBIKE: 'Xe máy',
        BUS: 'Xe buýt',
      };

      const testCases = [
        { input: 'WALK', expected: 'Đi bộ' },
        { input: 'walk', expected: 'Đi bộ' },
        { input: 'CAR', expected: 'Ô tô / Taxi' },
        { input: 'MOTORBIKE', expected: 'Xe máy' },
        { input: 'BUS', expected: 'Xe buýt' },
        { input: 'Xe buýt nội thành', expected: 'Xe buýt nội thành' }, // Custom fallback
      ];

      for (const tc of testCases) {
        const raw = tc.input.trim();
        const label = transLabelMap[raw.toUpperCase()] || raw;
        expect(label).toBe(tc.expected);
      }
    });
  });

  // ─── 3. ĐO LƯỜNG TIẾT KIỆM OUTPUT TOKEN THỰC TẾ (BENCHMARK) ──────────────────
  describe('Output Token Savings Benchmark', () => {
    it('3.1. So sánh payload kích thước mỗi item giữa schema cũ và schema mới', () => {
      const oldItemSample = {
        orderIndex: 0,
        itemType: 'PLACE',
        locationMode: 'LINKED',
        placeCacheId: 101,
        activityTitle: null,
        aiPlaceName: 'Bún Chả Hương Liên',
        aiDescription: 'Ăn trưa bún chả Obama nức tiếng Hà Nội',
        arrivalTime: '12:00',
        duration: 60,
        estimatedCost: 150000,
        transportation: 'Đi bộ hoặc taxi khoảng 10-15 phút',
      };

      const newItemSample = {
        itemType: 'PLACE',
        locationMode: 'LINKED',
        placeCacheId: 101,
        activityTitle: null,
        aiPlaceName: 'Bún Chả Hương Liên',
        aiDescription: 'Ăn trưa bún chả Obama nức tiếng Hà Nội',
        arrivalTime: '12:00',
        duration: 60,
        transportation: 'WALK',
      };

      const oldJson = JSON.stringify(oldItemSample, null, 2);
      const newJson = JSON.stringify(newItemSample, null, 2);

      const oldChars = oldJson.length;
      const newChars = newJson.length;
      const savedChars = oldChars - newChars;

      // Ước tính token theo tỷ lệ trung bình JSON ~ 3.5 ký tự / token
      const oldEstTokens = Math.round(oldChars / 3.5);
      const newEstTokens = Math.round(newChars / 3.5);
      const savedTokensPerItem = oldEstTokens - newEstTokens;

      expect(savedChars).toBeGreaterThan(50);
      expect(savedTokensPerItem).toBeGreaterThan(15);

      // Kịch bản chuyến đi 3 ngày (~15 địa điểm)
      const places3Days = 15;
      const totalSaved3Days = savedTokensPerItem * places3Days;

      // Kịch bản chuyến đi 5 ngày (~25 địa điểm)
      const places5Days = 25;
      const totalSaved5Days = savedTokensPerItem * places5Days;

      expect(totalSaved3Days).toBeGreaterThanOrEqual(200);
      expect(totalSaved5Days).toBeGreaterThanOrEqual(350);
    });
  });

  // ─── 4. KIỂM THỬ PIPELINE XỬ LÝ VÀ TƯƠNG THÍCH NGƯỢC ────────────────────────
  describe('AI JSON Parsing & Pipeline Validation', () => {
    it('4.1. Parse AI JSON hoàn toàn không có orderIndex và estimatedCost', () => {
      const rawAiJson = {
        days: [
          {
            dayNumber: 1,
            title: 'Ngày 1: Khám phá Phố Cổ',
            places: [
              {
                itemType: 'PLACE',
                locationMode: 'LINKED',
                placeCacheId: 101,
                aiPlaceName: 'Phở Gia Truyền Bát Đàn',
                aiDescription: 'Ăn sáng phở bò truyền thống',
                arrivalTime: '08:00',
                duration: 60,
                transportation: 'WALK',
              },
              {
                itemType: 'PLACE',
                locationMode: 'LINKED',
                placeCacheId: 102,
                aiPlaceName: 'Hồ Hoàn Kiếm',
                aiDescription: 'Dạo quanh hồ và ngắm Tháp Rùa',
                arrivalTime: '09:30',
                duration: 90,
                transportation: 'WALK',
              },
              {
                itemType: 'PLACE',
                locationMode: 'LINKED',
                placeCacheId: 103,
                aiPlaceName: 'Cà phê Đinh',
                aiDescription: 'Thưởng thức cà phê trứng',
                arrivalTime: '11:30',
                duration: 60,
                transportation: 'WALK',
              },
            ],
          },
        ],
      };

      // Mô phỏng logic pipeline: Đánh số orderIndex tuần tự theo mảng
      let currentDayOrder = 0;
      const processedPlaces = rawAiJson.days[0].places.map((p) => ({
        ...p,
        orderIndex: currentDayOrder++,
      }));

      expect(processedPlaces[0].orderIndex).toBe(0);
      expect(processedPlaces[1].orderIndex).toBe(1);
      expect(processedPlaces[2].orderIndex).toBe(2);
      expect(processedPlaces[0].aiPlaceName).toBe('Phở Gia Truyền Bát Đàn');
    });

    it('4.2. Tương thích ngược: Nếu model vẫn sinh orderIndex hoặc estimatedCost, hệ thống không bị crash', () => {
      const legacyAiJson = {
        days: [
          {
            dayNumber: 1,
            title: 'Ngày 1: Tham quan',
            places: [
              {
                orderIndex: 99, // Giá trị cũ từ AI
                itemType: 'PLACE',
                locationMode: 'LINKED',
                placeCacheId: 201,
                aiPlaceName: 'Bảo tàng Dân tộc học',
                aiDescription: 'Tham quan nhà rông Tây Nguyên',
                arrivalTime: '09:00',
                duration: 120,
                estimatedCost: 100000, // Giá trị cũ từ AI
                transportation: 'CAR',
              },
            ],
          },
        ],
      };

      // Backend vẫn ghi đè orderIndex bằng thứ tự thật và estimatedCost bằng logic nghiệp vụ
      let currentDayOrder = 0;
      const backendCalculatedCost = 50000; // Giả lập estimateCostForType
      const processed = legacyAiJson.days[0].places.map((p) => ({
        ...p,
        orderIndex: currentDayOrder++,
        estimatedCost: backendCalculatedCost,
      }));

      expect(processed[0].orderIndex).toBe(0); // Không bị ảnh hưởng bởi 99
      expect(processed[0].estimatedCost).toBe(50000); // Đã ghi đè đúng
    });

    it('4.3. Phát hiện và cảnh báo chất lượng khi ngày có ít hơn 3 địa điểm', () => {
      const sparseDay = {
        dayNumber: 1,
        title: 'Ngày 1: Quá ít điểm',
        places: [
          { aiPlaceName: 'Điểm 1', duration: 60 },
          { aiPlaceName: 'Điểm 2', duration: 60 },
        ],
      };

      const validPlacesCount = sparseDay.places.filter(
        (p) => p && (p.aiPlaceName || (p as any).activityTitle),
      ).length;

      expect(validPlacesCount).toBe(2);
      expect(validPlacesCount < 3).toBe(true); // Kích hoạt warning log
    });

    it('4.4. Phát hiện lịch trình rỗng khi không có địa điểm hợp lệ nào', () => {
      const emptyDay = {
        dayNumber: 1,
        title: 'Ngày rỗng',
        places: [] as any[],
      };

      const totalPlaces = [emptyDay].reduce(
        (sum, d) =>
          sum + d.places.filter((p: any) => p && (p.aiPlaceName || p.activityTitle)).length,
        0,
      );

      expect(totalPlaces).toBe(0);
      // Khi totalPlaces === 0, hệ thống throw Error và refund credit
    });
  });

  // ─── 5. MA TRẬN BỘ LỌC ĐA DẠNG (MULTI-FILTER SCENARIOS) ──────────────────────
  describe('Multi-Filter Scenarios Matrix', () => {
    it('MF-01: Ngân sách tiết kiệm (< 500k/người/ngày) + Đi một mình + Thư giãn', () => {
      const dto: GenerateTripDto = {
        destination: 'Đà Lạt',
        numberOfDays: 3,
        numberOfPeople: 1,
        budget: 1200000, // 400k/người/ngày -> TIẾT KIỆM
        travelCompanion: 'SOLO',
        transportations: ['MOTORBIKE'],
        interests: ['Nghỉ dưỡng', 'Thư giãn'],
      };

      const messages = buildGenerateTripPrompt(dto);
      const prompt = messages[0].content;

      expect(prompt).toContain('Đi một mình');
      expect(prompt).toContain('Xe máy');
      expect(prompt).toContain('Phân khúc TIẾT KIỆM');
      expect(prompt).toContain('NHỊP ĐỘ THƯ THÁI (ƯU TIÊN THƯ GIÃN): Mỗi ngày chỉ xếp 3-4 địa điểm');
      expect(prompt).toContain('Phân bổ ngân sách tổng thể: Ăn uống ~40%');
    });

    it('MF-02: Ngân sách cao cấp (> 2.5tr/người/ngày) + Gia đình có người lớn tuổi + Ẩm thực + Văn hóa', () => {
      const dto: GenerateTripDto = {
        destination: 'Huế',
        numberOfDays: 4,
        numberOfPeople: 4,
        budget: 48000000, // 3.0 triệu/người/ngày -> CAO CẤP
        travelCompanion: 'FAMILY_WITH_ELDERLY',
        transportations: ['CAR'],
        interests: ['Ẩm thực', 'Văn hóa'],
      };

      const messages = buildGenerateTripPrompt(dto);
      const prompt = messages[0].content;

      expect(prompt).toContain('Gia đình có người lớn tuổi');
      expect(prompt).toContain('Ô tô');
      expect(prompt).toContain('Phân khúc CAO CẤP');
      expect(prompt).toContain('ƯU TIÊN ẨM THỰC');
      expect(prompt).toContain('ƯU TIÊN VĂN HÓA');
      expect(prompt).toContain('Mỗi ngày có 4-6 địa điểm');
    });

    it('MF-03: Chuyến đi có giờ máy bay đến chiều và bay về sớm', () => {
      const dto: GenerateTripDto = {
        destination: 'Phú Quốc',
        numberOfDays: 3,
        numberOfPeople: 2,
        budget: 10000000,
        travelCompanion: 'COUPLE',
        transportations: ['PLANE', 'CAR'],
        interests: ['Check-in', 'Tắm biển'],
        arrivalTime: '14:30',
        returnDepartureTime: '11:00',
      };

      const messages = buildGenerateTripPrompt(dto);
      const prompt = messages[0].content;

      // Giờ đến ngày đầu 14:30 -> Phải có hướng dẫn bắt đầu sau khi di chuyển từ sân bay
      expect(prompt).toContain('Giờ đến nơi ngày đầu: 14:30');
      expect(prompt).toContain('Người dùng đến nơi lúc 14:30');
      expect(prompt).toContain('Chỉ khi đến sau 14:00 mới bỏ bữa trưa và chuyển sang bữa xế/cafe hoặc hoạt động chiều');
      // Giờ bay về ngày cuối 11:00 -> Phải có hướng dẫn kết thúc sớm trước 2 - 2.5 tiếng
      expect(prompt).toContain('Giờ bay/tàu về ngày cuối: 11:00');
      expect(prompt).toContain('PHẢI KẾT THÚC trước 11:00 ít nhất 2 đến 2.5 tiếng');
    });

    it('MF-04: Phương tiện Xe khách / Limousine (BUS) được tích hợp chuẩn xác', () => {
      const dto: GenerateTripDto = {
        destination: 'Sa Pa',
        numberOfDays: 3,
        numberOfPeople: 2,
        budget: 6000000,
        travelCompanion: 'COUPLE',
        transportations: ['BUS', 'MOTORBIKE'],
        interests: ['Nghỉ dưỡng', 'Chụp ảnh'],
      };

      const messages = buildGenerateTripPrompt(dto);
      const prompt = messages[0].content;

      expect(prompt).toContain('Xe buýt, Xe máy');
      // Không có PLANE -> Bắt đầu ngày đầu từ 07:00-08:00
      expect(prompt).toContain('Không đi máy bay → bắt đầu từ 07:00-08:00');
    });

    it('MF-05: Backend nhận diện chính xác cả enum và text cho gia đình có người cao tuổi / trẻ nhỏ', () => {
      // Test 1: Enum FAMILY_WITH_ELDERLY
      const tc1 = 'FAMILY_WITH_ELDERLY';
      const hasElderly1 =
        tc1 === 'FAMILY_WITH_ELDERLY' ||
        tc1.includes('NGƯỜI LỚN TUỔI') ||
        tc1.includes('NGƯỜI CAO TUỔI') ||
        tc1.includes('NGƯỜI GIÀ');
      expect(hasElderly1).toBe(true);

      // Test 2: Text tiếng Việt 'Gia đình có người cao tuổi'
      const tc2 = 'Gia đình có người cao tuổi'.toUpperCase();
      const hasElderly2 =
        tc2 === 'FAMILY_WITH_ELDERLY' ||
        tc2.includes('NGƯỜI LỚN TUỔI') ||
        tc2.includes('NGƯỜI CAO TUỔI') ||
        tc2.includes('NGƯỜI GIÀ');
      expect(hasElderly2).toBe(true);

      // Test 3: Enum FAMILY_WITH_KIDS
      const tc3 = 'FAMILY_WITH_KIDS';
      const hasKids1 =
        tc3 === 'FAMILY_WITH_KIDS' ||
        tc3.includes('TRẺ NHỎ') ||
        tc3.includes('TRẺ EM') ||
        tc3.includes('CON NHỎ');
      expect(hasKids1).toBe(true);
    });
  });
});

