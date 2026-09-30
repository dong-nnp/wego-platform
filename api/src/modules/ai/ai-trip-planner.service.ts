import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GroqService, ChatMessage } from './groq.service';
import { CREDIT_COSTS, CreditAction } from './constants/credit-costs';
import { BuildTripDraftDto } from './dto/build-trip-draft.dto';
import { GenerateTripDto } from './dto/generate-trip.dto';
import { PlacesService } from '../places/places.service';
import { stripDiacritics } from '../places/utils/text.util';
import { estimateCostForType } from './constants/place-cost.config';
import { mapConcurrent, PipelineTimer } from './utils/concurrency.util';
import { resolveAiPlaceCandidate } from './utils/place-matcher.util';

/**
 * Kiểm tra xem tên có chứa các từ khóa đặc trưng cho địa điểm kinh doanh cụ thể không
 * (ngăn chặn hành vi lách luật đưa quán xá vào ACTIVITY)
 */
export function isDisguisedBusinessPlace(name: string): boolean {
  const lower = name.toLowerCase();
  const businessIndicators = [
    'quán', 'nhà hàng', 'restaurant', 'cafe', 'cà phê', 'coffee', 'tiệm',
    'bar', 'pub', 'bảo tàng', 'museum', 'chùa', 'đền', 'bà nà', 'vinwonders',
    'safari', 'chợ đêm', 'khu du lịch'
  ];
  return businessIndicators.some((ind) => lower.includes(ind));
}

/**
 * Kiểm tra xem tên có phải là hoạt động tự do thực sự không
 */
export function isGenericActivity(name: string): boolean {
  const lower = name.toLowerCase();
  const activityIndicators = [
    'nghỉ ngơi', 'nghỉ trưa', 'thời gian tự do', 'tự do', 'tự túc', 'ăn sáng tự túc',
    'đi dạo', 'dạo bộ', 'tắm biển', 'ngắm hoàng hôn', 'ngắm bình minh',
    'check-in khách sạn', 'nhận phòng', 'trả phòng', 'di chuyển'
  ];
  return activityIndicators.some((act) => lower.includes(act));
}

// ─── Prompt A — Extract context từ chat history ──────────────────────────────

function buildExtractContextPrompt(messages: { sender: string; content: string }[]): ChatMessage[] {
  const chatHistory = messages
    .map((m) => `${m.sender === 'USER' ? 'Người dùng' : 'AI'}: ${m.content}`)
    .join('\n');

  return [
    {
      role: 'system',
      content: `Bạn là trợ lý phân tích hội thoại du lịch. Nhiệm vụ: đọc lịch sử chat và trích xuất thông tin du lịch.

LUÔN trả về JSON với đúng cấu trúc sau, KHÔNG thêm text nào khác:
{
  "destination": string | null,
  "budget": number | null,
  "interests": string[] | null,
  "numberOfDays": number | null,
  "numberOfPeople": number | null,
  "travelCompanion": string | null,
  "startDate": string | null,
  "transportations": string[] | null,
  "arrivalTime": string | null,
  "returnDepartureTime": string | null,
  "suggestedPlaceNames": string[]
}

QUY TẮC:
- Chỉ trích xuất thông tin người dùng ĐÃ NÓI RÕ, KHÔNG suy đoán.
- QUAN TRỌNG: Nếu người dùng thay đổi ý định (ví dụ: ban đầu hỏi đi Đà Lạt nhưng sau đó nói 'đổi sang đi Nha Trang' hoặc 'thôi đi Sa Pa'), HÃY LẤY ĐIỂM ĐẾN MỚI NHẤT và KHÔNG giữ lại các địa điểm của điểm đến cũ.
- Nếu thông tin không được đề cập → trả null.
- "suggestedPlaceNames" chỉ bao gồm tên địa điểm CỤ THỂ của ĐIỂM ĐẾN MỚI NHẤT.
- interests: mảng các sở thích/ưu tiên, chỉ chọn từ: "sightseeing"|"dining"|"photography"|"relaxation"|"experience"|"culture". Nếu không rõ → null.
- travelCompanion: "SOLO"|"COUPLE"|"FRIENDS"|"FAMILY_WITH_KIDS"|"FAMILY_WITH_ELDERLY"
- startDate: ngày bắt đầu đi định dạng "YYYY-MM-DD" nếu người dùng có nói rõ ngày khởi hành (ví dụ: "đi ngày 20/10/2026", "2026-11-01"). Nếu không đề cập → null.
- transportations: mảng các phương tiện, chỉ dùng: "PLANE"|"CAR"|"TRAIN"|"MOTORBIKE"|"BUS"|"WALK"
- arrivalTime: giờ đến nơi ngày đầu, định dạng "HH:mm" (ví dụ: "10:30"). Trích xuất từ câu như "bay đến lúc 10h30", "tàu đến 14:00", "đến nơi khoảng 9h".
- returnDepartureTime: giờ chuyến bay/tàu/xe về ngày cuối, định dạng "HH:mm". Trích xuất từ câu như "bay về lúc 18h", "tàu về 15:00", "chuyến bay về 20h".`,
    },
    {
      role: 'user',
      content: `Đây là lịch sử chat giữa người dùng và AI trợ lý du lịch:\n\n${chatHistory}\n\nHãy trích xuất thông tin du lịch từ cuộc hội thoại trên.`,
    },
  ];
}

// ─── Priority Parsing ────────────────────────────────────────────────────────

export interface ParsedPriorities {
  hasSightseeing: boolean;
  hasDining: boolean;
  hasPhotography: boolean;
  hasRelaxation: boolean;
  hasExperience: boolean;
  hasCulture: boolean;
  isBalanced: boolean;
  labels: string[];
}

export function parsePriorities(interests?: string[]): ParsedPriorities {
  const list = (interests || []).map((s) => s.toLowerCase().trim());
  const hasSightseeing = list.some(
    (s) =>
      s === 'sightseeing' ||
      s.includes('tham quan') ||
      s.includes('danh lam') ||
      s.includes('thắng cảnh') ||
      s.includes('ngắm'),
  );
  const hasDining = list.some(
    (s) =>
      s === 'dining' ||
      s.includes('ẩm thực') ||
      s.includes('ăn uống') ||
      s.includes('đặc sản') ||
      s.includes('quán') ||
      s.includes('food'),
  );
  const hasPhotography = list.some(
    (s) =>
      s === 'photography' ||
      s === 'photo' ||
      s.includes('chụp ảnh') ||
      s.includes('chụp hình') ||
      s.includes('check-in') ||
      s.includes('sống ảo') ||
      s.includes('view đẹp'),
  );
  const hasRelaxation = list.some(
    (s) =>
      s === 'relaxation' ||
      s === 'relax' ||
      s.includes('thư giãn') ||
      s.includes('nghỉ ngơi') ||
      s.includes('chill') ||
      s.includes('yên tĩnh') ||
      s.includes('nghỉ dưỡng'),
  );
  const hasExperience = list.some(
    (s) =>
      s === 'experience' ||
      s.includes('trải nghiệm') ||
      s.includes('khám phá') ||
      s.includes('workshop') ||
      s.includes('vui chơi') ||
      s.includes('hoạt động'),
  );
  const hasCulture = list.some(
    (s) =>
      s === 'culture' ||
      s.includes('văn hóa') ||
      s.includes('lịch sử') ||
      s.includes('bảo tàng') ||
      s.includes('di tích') ||
      s.includes('làng nghề'),
  );

  const labels: string[] = [];
  if (hasSightseeing) labels.push('Tham quan (danh thắng, điểm nổi bật)');
  if (hasDining) labels.push('Ẩm thực (đặc sản, quán địa phương)');
  if (hasPhotography) labels.push('Chụp ảnh (view đẹp, điểm check-in)');
  if (hasRelaxation) labels.push('Thư giãn (cafe yên tĩnh, ngắm cảnh, nhịp độ thảnh thơi)');
  if (hasExperience) labels.push('Trải nghiệm (vui chơi, workshop, khám phá)');
  if (hasCulture) labels.push('Văn hóa (bảo tàng, di tích, làng nghề)');

  const isBalanced = labels.length === 0;

  return {
    hasSightseeing,
    hasDining,
    hasPhotography,
    hasRelaxation,
    hasExperience,
    hasCulture,
    isBalanced,
    labels: isBalanced ? ['Lịch trình cân bằng (hài hòa các thể loại)'] : labels,
  };
}

// ─── Prompt B — Generate Trip Itinerary ──────────────────────────────────────

function buildGenerateTripPrompt(
  dto: GenerateTripDto,
  selectedPlaces?: Array<{ id?: number; name: string; formattedAddress?: string | null; types?: string | null }>,
  groundedPlaces?: Array<{ id?: number; name: string; formattedAddress?: string | null; types?: string | null }>,
): ChatMessage[] {
  const companion: Record<string, string> = {
    SOLO: 'Đi một mình',
    COUPLE: 'Cặp đôi',
    FRIENDS: 'Nhóm bạn bè',
    FAMILY_WITH_KIDS: 'Gia đình có trẻ nhỏ',
    FAMILY_WITH_ELDERLY: 'Gia đình có người lớn tuổi',
  };
  const transport: Record<string, string> = {
    PLANE: 'Máy bay', CAR: 'Ô tô', TRAIN: 'Tàu hỏa',
    MOTORBIKE: 'Xe máy', BUS: 'Xe buýt', WALK: 'Đi bộ',
  };

  const companionText = dto.travelCompanion ? companion[dto.travelCompanion] ?? dto.travelCompanion : 'Không xác định';
  const transportText = dto.transportations?.map(t => transport[t] ?? t).join(', ') ?? 'Không xác định';
  const budgetText = dto.budget ? `${(dto.budget / 1000000).toFixed(1)} triệu VNĐ` : 'Không giới hạn';
  
  let budgetTierGuidance = '';
  if (dto.budget && (dto.numberOfDays ?? 3) && (dto.numberOfPeople ?? 2)) {
    const days = dto.numberOfDays ?? 3;
    const people = dto.numberOfPeople ?? 2;
    const dailyBudgetPerPerson = Math.round(dto.budget / (days * people));
    const dailyFormatted = Math.round(dailyBudgetPerPerson / 1000).toLocaleString('vi-VN');
    if (dailyBudgetPerPerson < 600000) {
      budgetTierGuidance = `Phân khúc TIẾT KIỆM (~${dailyFormatted}k/người/ngày): Ưu tiên các quán ăn bình dân ngon, đặc sản vỉa hè/chợ đêm, điểm tham quan vé rẻ hoặc miễn phí.`;
    } else if (dailyBudgetPerPerson <= 1500000) {
      budgetTierGuidance = `Phân khúc TIÊU CHUẨN (~${dailyFormatted}k/người/ngày): Cân đối hài hòa giữa nhà hàng tầm trung, quán đặc sản có thương hiệu và các khu vui chơi/thắng cảnh có thu phí phổ biến.`;
    } else {
      budgetTierGuidance = `Phân khúc CAO CẤP / THOẢI MÁI (~${dailyFormatted}k/người/ngày): Ưu tiên nhà hàng sang trọng, hải sản tươi sống cao cấp, trải nghiệm dịch vụ chất lượng cao.`;
    }
  }

  const priorities = parsePriorities(dto.interests);
  const interestsText = priorities.labels.join('; ');
  const startDateText = dto.startDate ?? 'Chưa xác định';

  // ── Dynamic first-day / last-day scheduling rules ──
  const hasPlane = dto.transportations?.includes('PLANE') ?? false;

  let firstDayRule: string;
  if (dto.arrivalTime) {
    // User provides exact arrival time → start ~1h after (transfer from airport/station)
    firstDayRule = `Ngày đầu tiên: Người dùng đến nơi lúc ${dto.arrivalTime}. Tính thêm ~60 phút di chuyển từ sân bay/ga/bến xe, hoạt động đầu tiên bắt đầu sau khoảng thời gian này. NGOẠI LỆ giờ ăn: Nếu giờ đến nơi đã qua khung giờ bữa ăn nào (ví dụ đến nơi sau 08:30 bỏ bữa sáng, sau 13:00 bỏ bữa trưa), TUYỆT ĐỐI KHÔNG xếp bữa ăn đó mà chuyển thẳng sang hoạt động kế tiếp phù hợp thực tế.`;
  } else if (hasPlane) {
    firstDayRule = `Ngày đầu tiên: Đi máy bay nhưng CHƯA BIẾT giờ đến → mặc định bắt đầu từ 10:00-11:00 (sau khi bay + di chuyển từ sân bay). Bỏ bữa sáng, bắt đầu từ tham quan sáng hoặc bữa trưa.`;
  } else {
    firstDayRule = `Ngày đầu tiên: Không đi máy bay → bắt đầu từ 07:00-08:00 với bữa sáng như bình thường.`;
  }

  let lastDayRule: string;
  if (dto.returnDepartureTime) {
    // User provides return flight/train departure time → activities must end 2-2.5h prior (check-in + transfer)
    lastDayRule = `Ngày cuối cùng: Chuyến bay/tàu/xe về khởi hành lúc ${dto.returnDepartureTime}. Cần có mặt làm thủ tục và tính thời gian di chuyển, do đó TOÀN BỘ hoạt động của ngày cuối PHẢI KẾT THÚC trước ${dto.returnDepartureTime} ít nhất 2 đến 2.5 tiếng. Bỏ qua các hoạt động và bữa ăn sau mốc này (ví dụ: nếu bay về lúc 14:00 → kết thúc trước 11:30-12:00, không xếp hoạt động chiều/tối).`;
  } else if (hasPlane) {
    lastDayRule = `Ngày cuối cùng: Đi máy bay nhưng CHƯA BIẾT giờ bay về → mặc định kết thúc trước 15:00-16:00 để kịp ra sân bay. Bỏ hoạt động tối.`;
  } else {
    lastDayRule = `Ngày cuối cùng: Không đi máy bay → kết thúc trước 16:00-17:00 để còn di chuyển về.`;
  }

  let selectedPlacesSection = '';
  if (selectedPlaces && selectedPlaces.length > 0) {
    const list = selectedPlaces
      .map((p) => {
        const details = [p.types, p.formattedAddress].filter(Boolean).join(' | ');
        const idPrefix = p.id != null ? `[ID: ${p.id}] ` : '';
        return `- ${idPrefix}Tên: "${p.name}" (${details})`;
      })
      .join('\n');
    selectedPlacesSection = `
ĐỊA ĐIỂM NGƯỜI DÙNG CHỈ ĐỊNH (BẮT BUỘC ĐƯA VÀO LỊCH TRÌNH):
${list}

QUY TẮC CHO ĐỊA ĐIỂM NGƯỜI DÙNG CHỈ ĐỊNH:
- TẤT CẢ các địa điểm trên PHẢI xuất hiện trong lịch trình, phân bổ vào ngày và khung giờ phù hợp nhất.
- BẮT BUỘC đặt "itemType": "PLACE" và điền đúng "placeCacheId": ID tương ứng trong [ID: ...].
- MỖI ĐỊA ĐIỂM CHỈ XUẤT HIỆN DUY NHẤT 1 LẦN trong toàn bộ chuyến đi.
`;
  }

  let groundedPlacesSection = '';
  if (groundedPlaces && groundedPlaces.length > 0) {
    const list = groundedPlaces
      .map((p) => {
        const details = [p.types, p.formattedAddress].filter(Boolean).join(' | ');
        const idPrefix = p.id != null ? `[ID: ${p.id}] ` : '';
        return `- ${idPrefix}Tên: "${p.name}" (${details})`;
      })
      .join('\n');
    groundedPlacesSection = `
DANH SÁCH ĐỊA ĐIỂM THỰC TẾ ĐÃ XÁC MINH CÓ TOẠ ĐỘ GPS TẠI ${dto.destination ?? 'ĐIỂM ĐẾN'}:
${list}

QUY TẮC BẮT BUỘC VỀ ĐỊA ĐIỂM VÀ HOẠT ĐỘNG (XÁC ĐỊNH VỊ TRÍ CHUẨN XÁC):
Mỗi mục trong lịch trình bao gồm:
- "itemType": "PLACE" | "ACTIVITY"
- "locationMode": "LINKED" | "STAY_AT_PREVIOUS" | "UNSPECIFIED"
- "placeCacheId": ID số nguyên từ danh sách ứng viên (hoặc null nếu UNSPECIFIED/STAY_AT_PREVIOUS)
- "activityTitle": Tiêu đề hoạt động (nếu là ACTIVITY) hoặc null (nếu là PLACE)
- "aiPlaceName": Tên địa điểm chính thức tương ứng từ danh sách ứng viên (hoặc null nếu UNSPECIFIED)

4 TRƯỜNG HỢP:
1. ĐỊA ĐIỂM CỤ THỂ (Nhà hàng, quán ăn, quán cafe, bảo tàng, danh thắng, khu vui chơi, chợ):
   - "itemType": "PLACE", "locationMode": "LINKED"
   - BẮT BUỘC chọn ID từ danh sách [ID: ...] ở trên, điền vào "placeCacheId" (ví dụ: "placeCacheId": 101).
   - "aiPlaceName" ghi đúng tên địa điểm trong danh sách ứng viên.
   - TUYỆT ĐỐI KHÔNG tự bịa ra tên quán ăn, nhà hàng, cafe ngoài danh sách ứng viên.

2. HOẠT ĐỘNG TẠI NƠI CỤ THỂ (Dạo phố cổ ngắm đèn lồng, ngắm hoàng hôn sông Hoài, tắm biển...):
   - "itemType": "ACTIVITY", "locationMode": "LINKED"
   - BẮT BUỘC chọn ID nơi diễn ra từ danh sách [ID: ...], điền vào "placeCacheId".
   - "activityTitle": Mô tả việc làm (ví dụ: "Dạo phố cổ ngắm đèn lồng").
   - "aiPlaceName": Ghi đúng tên địa điểm tương ứng trong danh sách.

3. NGHỈ TẠI ĐỊA ĐIỂM NGAY TRƯỚC ĐÓ (Nghỉ ngơi, tiếp tục thư giãn tại cùng chỗ):
   - "itemType": "ACTIVITY", "locationMode": "STAY_AT_PREVIOUS", "placeCacheId": null.
   - "activityTitle": "Nghỉ ngơi tại chỗ" (hoặc mô tả việc làm).

4. KHOẢNG THỜI GIAN TỰ DO, CHƯA CHỐT NƠI ĐẾN:
   - "itemType": "ACTIVITY", "locationMode": "UNSPECIFIED", "placeCacheId": null.
   - "activityTitle": "Thời gian tự do khám phá" (hoặc "Ăn sáng tự túc").
   - KHÔNG ĐƯỢC chứa tên một quán ăn, khách sạn hoặc điểm cụ thể chưa xác minh.
`;
  }

  return [
    {
      role: 'system',
      content: `Bạn là WeGo AI — hệ thống lên lịch trình du lịch chuyên nghiệp tại Việt Nam. Bạn PHẢI phản hồi bằng một đối tượng JSON hợp lệ (valid JSON object) tuân thủ chính xác cấu trúc được cung cấp.

THÔNG TIN CHUYẾN ĐI:
- Điểm đến: ${dto.destination ?? 'Chưa xác định'}
- Số ngày: ${dto.numberOfDays ?? 3}
- Số người: ${dto.numberOfPeople ?? 2}
- Ngân sách: ${budgetText}
- Đi cùng: ${companionText}
- Phương tiện: ${transportText}
- Sở thích: ${interestsText}
- Ngày bắt đầu: ${startDateText}
- Giờ đến nơi ngày đầu: ${dto.arrivalTime ?? 'Chưa xác định'}
- Giờ bay/tàu về ngày cuối: ${dto.returnDepartureTime ?? 'Chưa xác định'}
${selectedPlacesSection}
${groundedPlacesSection}
LUÔN trả về JSON với ĐÚNG cấu trúc sau, KHÔNG thêm text nào khác:
{
  "days": [
    {
      "dayNumber": 1,
      "title": "Ngày 1: [Chủ đề ngày]",
      "places": [
        {
          "orderIndex": 0,
          "itemType": "PLACE",
          "locationMode": "LINKED",
          "placeCacheId": 101,
          "activityTitle": null,
          "aiPlaceName": "Tên địa điểm từ danh sách ứng viên",
          "aiDescription": "Mô tả ngắn 1-2 câu",
          "arrivalTime": "08:00",
          "duration": 90,
          "estimatedCost": 150000,
          "transportation": "Phương tiện di chuyển đến đây"
        }
      ]
    }
  ]
}

QUY TẮC BẮT BUỘC:
1. ${
  priorities.hasRelaxation
    ? 'NHỊP ĐỘ THƯ THÁI (ƯU TIÊN THƯ GIÃN): Mỗi ngày chỉ xếp 3-4 địa điểm. Tăng thời lượng dừng chân mỗi điểm (90-120 phút), có nhiều khoảng đệm nghỉ ngơi, cafe chill ngắm cảnh, tuyệt đối tránh lịch trình dồn dập.'
    : 'Mỗi ngày có 4-6 địa điểm, xen kẽ hợp lý giữa ĂN UỐNG và THAM QUAN / HOẠT ĐỘNG.'
}
2. KHUNG GIỜ BẮT BUỘC (QUAN TRỌNG NHẤT):
   - Bữa sáng: 07:00 – 08:30 (ăn sáng PHẢI bắt đầu trong khoảng này)
   - Tham quan sáng: 09:00 – 11:30
   - Bữa trưa: 11:30 – 13:00 (ăn trưa PHẢI bắt đầu trong khoảng này)
   - Tham quan chiều: 13:30 – 17:30
   - Bữa tối: 18:00 – 19:30 (ăn tối PHẢI bắt đầu trong khoảng này)
   - Hoạt động tối (tùy chọn): 20:00 – 22:00
   - TUYỆT ĐỐI KHÔNG sắp bữa ăn ngoài khung giờ trên (ví dụ: ăn lúc 15:00 hoặc 03:00 là SAI). Ngoại lệ: Xem quy tắc 6 & 7 để bỏ các bữa ăn không khả thi trong ngày đầu và ngày cuối.
3. THỜI LƯỢNG & TỐI ƯU CUNG ĐƯỜNG DI CHUYỂN:
   - Gom các địa điểm CÙNG KHU VỰC ĐỊA LÝ vào cùng 1 ngày/buổi (Ví dụ Phú Quốc: Bắc đảo ngày 1, Nam đảo ngày 2, Trung tâm Dương Đông ngày 3). TUYỆT ĐỐI KHÔNG xếp sáng Bắc Đảo - trưa Nam Đảo - chiều Bắc Đảo (chạy qua chạy lại 40-50km là vô lý!).
   - Mỗi bữa ăn: 60-90 phút. Điểm tham quan/vui chơi lớn (như VinWonders, Bà Nà Hills, Safari): 180-240 phút. Điểm tham quan nhẹ/ngắm cảnh: 60-90 phút.
   - Thời gian di chuyển: Giữa các điểm gần nhau trong cùng cụm: 15-20 phút. Giữa các cụm xa hơn: 35-50 phút.
   - arrivalTime của điểm sau = arrivalTime trước + duration trước + thời gian di chuyển thực tế. Các arrivalTime trong ngày PHẢI tăng dần liên tục theo orderIndex.
4. QUY TẮC CHI PHÍ & NGÂN SÁCH:
   - Trường "estimatedCost" chỉ cần ước lượng thô tượng trưng, hệ thống phía máy chủ sẽ tự động chuẩn hóa và tính lại chính xác chi phí thực tế cho cả đoàn ${dto.numberOfPeople ?? 2} người dựa trên loại hình địa điểm.
   - Phân bổ ngân sách tổng thể: Ăn uống ~40%, Tham quan ~30%, Di chuyển ~20%, Dự phòng ~10% (trong khoảng ngân sách dự kiến ${budgetText}).
   ${budgetTierGuidance ? `- Định hướng lựa chọn địa điểm theo mức chi tiêu: ${budgetTierGuidance}` : ''}
5. ${firstDayRule}
6. ${lastDayRule}
7. QUY TẮC KHÔNG TRÙNG LẶP ĐỊA ĐIỂM:
   - Toàn bộ các địa điểm tham quan, vui chơi, ăn uống, quán cà phê CHỈ XUẤT HIỆN DUY NHẤT 1 LẦN trong suốt cả chuyến đi ${dto.numberOfDays ?? 3} ngày.
   - TUYỆT ĐỐI KHÔNG xếp cùng một địa điểm (dù là địa điểm người dùng chỉ định hay AI tự gợi ý) lặp đi lặp lại ở nhiều ngày khác nhau (ngoại trừ khách sạn lưu trú nghỉ đêm nếu có). Mọi ngày phải có trải nghiệm mới mẻ, phong phú và khác biệt.

QUY TẮC ƯU TIÊN DU LỊCH CỦA NGƯỜI DÙNG:
- NGUYÊN TẮC: Các mục người dùng chọn là ƯU TIÊN TRỌNG TÂM, KHÔNG PHẢI bộ lọc loại trừ. Bắt buộc vẫn phải bố trí đầy đủ các bữa ăn chính (sáng - trưa - tối) theo đúng khung giờ sinh học bất kể sở thích nào được chọn.
${priorities.hasRelaxation ? `- ƯU TIÊN THƯ GIÃN: Lên lịch trình thảnh thơi, ít điểm (3-4 điểm/ngày), nghỉ trưa dài hơn, ưu tiên các quán cafe yên tĩnh view thiên nhiên thanh bình, không gian mở, ngắm hoàng hôn chậm rãi, không hối hả.` : ''}
${priorities.hasPhotography ? `- ƯU TIÊN CHỤP ẢNH: Tuyển chọn các địa điểm có visual đẹp, góc check-in nổi bật, cảnh quan ngoạn mục, quán cafe decor đẹp, điểm săn mây/ngắm hoàng hôn đúng khung giờ đẹp nhất (golden hour). Bố trí thời gian dừng chân rộng rãi (75-90 phút) để du khách chụp ảnh thoải mái.` : ''}
${priorities.hasDining ? `- ƯU TIÊN ẨM THỰC: Đưa vào các quán ăn đặc sản bản địa trứ danh, quán ăn nổi tiếng lâu năm của ${dto.destination ?? 'địa phương'}, có thể bổ sung food tour hoặc các món ăn vặt đường phố nổi tiếng.` : ''}
${priorities.hasCulture ? `- ƯU TIÊN VĂN HÓA: Ưu tiên đưa vào các bảo tàng, di tích lịch sử, làng nghề truyền thống, chùa/nhà thờ cổ kính, di sản văn hóa đặc sắc.` : ''}
${priorities.hasExperience ? `- ƯU TIÊN TRẢI NGHIỆM: Đưa vào các hoạt động tương tác, vui chơi giải trí, workshop làm đồ thủ công, thể thao ngoài trời hoặc tour khám phá thực tế.` : ''}
${priorities.hasSightseeing ? `- ƯU TIÊN THAM QUAN: Tập trung vào các danh lam thắng cảnh biểu tượng và các điểm đến nổi tiếng không thể bỏ lỡ tại ${dto.destination ?? 'địa phương'}.` : ''}
${priorities.isBalanced ? `- LỊCH TRÌNH CÂN BẰNG: Phân bổ hài hòa, vừa phải giữa danh lam thắng cảnh, ẩm thực bản địa, cafe thư giãn và trải nghiệm nhẹ nhàng.` : ''}

QUY TẮC THEO ĐỐI TƯỢNG:
- FAMILY_WITH_KIDS: Tránh bar/pub/nightlife. Ưu tiên công viên, bảo tàng, khu vui chơi. Thêm thời gian nghỉ ngơi.
- FAMILY_WITH_ELDERLY: Tránh leo núi/hoạt động nặng. Di chuyển ngắn. Nghỉ trưa dài hơn. Ưu tiên di chuyển bằng ô tô/taxi.
- COUPLE: Ưu tiên quán cafe lãng mạn, nhà hàng view đẹp, hoạt động trải nghiệm đôi.
- FRIENDS: Có thể thêm nightlife, quán nhậu, hoạt động nhóm.
- SOLO: Linh hoạt, có thể thêm homestay, giao lưu, khám phá bản địa.

QUY TẮC PHƯƠNG TIỆN & CHI PHÍ ĐI LẠI:
- Ưu tiên phương tiện người dùng đã chọn: ${transportText}.
- Ghi rõ phương tiện cụ thể trong trường "transportation" (ví dụ: "Taxi / Grab 4 chỗ (~15 phút, ~80.000đ)", "Thuê xe máy di chuyển 5km (~10 phút)", "Xe buýt VinBus miễn phí").

ĐỊA ĐIỂM:
- Gợi ý địa điểm CÓ THẬT, NỔI TIẾNG tại ${dto.destination ?? 'điểm đến'}.
- aiPlaceName phải là TÊN CỤ THỂ (ví dụ: "Phở Thìn Lò Đúc", "Bà Nà Hills", "Chợ Hàn"), KHÔNG ĐƯỢC ghi chung chung ("Quán ăn", "Cafe").
- aiDescription ngắn gọn 1-2 câu: đặc trưng + tip thực tế.`,
    },
    {
      role: 'user',
      content: `Hãy tạo lịch trình ${dto.numberOfDays ?? 3} ngày tại ${dto.destination ?? 'Việt Nam'} cho ${dto.numberOfPeople ?? 2} người, ngân sách ${budgetText}, đi cùng ${companionText}, phương tiện chính: ${transportText}. Sở thích: ${interestsText}.`,
    },
  ];
}

// ─── Service ────────────────────────────────────────────────────────────────

@Injectable()
export class AiTripPlannerService {
  private readonly logger = new Logger(AiTripPlannerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly groqService: GroqService,
    private readonly placesService: PlacesService,
  ) {}

  // ─── Credit ─────────────────────────────────────────────────────────────────

  /**
   * Atomic credit deduction — chống race condition (TOCTOU).
   * Dùng `updateMany` với điều kiện `gte` để đảm bảo chỉ 1 request thắng.
   */
  async holdCredit(userId: number, action: CreditAction): Promise<boolean> {
    const cost = CREDIT_COSTS[action];
    if (cost === 0) return true;

    const result = await this.prisma.user.updateMany({
      where: { id: userId, remainingTrips: { gte: cost } },
      data: { remainingTrips: { decrement: cost } },
    });

    return result.count > 0;
  }

  // ─── build-trip-draft ────────────────────────────────────────────────────────

  /**
   * Chat → Form bridge (Prompt A).
   * 1. Nếu `Conversation.extractedDestination` đã cache → dùng luôn, skip Groq.
   * 2. Nếu chưa → gọi Groq nhẹ extract context → lưu vào extracted*.
   * 3. Merge `selectedPlaceIds` từ DTO + `suggestedPlaces` từ message.
   * 4. Trả TripDraftResponse cho FE pre-fill form.
   */
  async buildTripDraft(conversationId: number, dto: BuildTripDraftDto) {
    const conversation = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    // 1. Gọi Groq trích xuất context mới nhất từ lịch sử chat
    this.logger.debug(`[build-trip-draft] Trích xuất context cho conversation #${conversationId}`);
    const prompt = buildExtractContextPrompt(conversation.messages);
    const raw = await this.groqService.jsonCompletion(prompt, 0.2);

    const extracted = {
      destination: (raw['destination'] as string | null) ?? null,
      budget: (raw['budget'] as number | null) ?? null,
      interests: (raw['interests'] as string[] | null) ?? null,
      numberOfDays: (raw['numberOfDays'] as number | null) ?? null,
      numberOfPeople: (raw['numberOfPeople'] as number | null) ?? null,
      travelCompanion: (raw['travelCompanion'] as string | null) ?? null,
      startDate: (raw['startDate'] as string | null) ?? null,
      arrivalTime: (raw['arrivalTime'] as string | null) ?? null,
      returnDepartureTime: (raw['returnDepartureTime'] as string | null) ?? null,
      suggestedPlaceNames: (raw['suggestedPlaceNames'] as string[]) ?? [],
    };

    // Cập nhật context vào Conversation
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        extractedDestination: extracted.destination,
        extractedBudget: extracted.budget,
        extractedCategory: extracted.interests?.join(', ') ?? null,
      },
    });

    // 4. Phân định rõ: selectedPlaceIds CHỈ lấy đúng địa điểm user thực sự chọn trong DTO
    // Tuyệt đối không tự ý nhồi các địa điểm gợi ý chưa chọn vào selectedPlaceIds
    const selectedPlaceIds: string[] = dto.selectedPlaceIds
      ? [...new Set(dto.selectedPlaceIds.filter(Boolean))]
      : [];

    return {
      destination: extracted.destination,
      budget: extracted.budget,
      interests: extracted.interests,
      numberOfDays: extracted.numberOfDays,
      numberOfPeople: extracted.numberOfPeople,
      travelCompanion: extracted.travelCompanion,
      startDate: extracted.startDate ?? null,
      arrivalTime: extracted.arrivalTime,
      returnDepartureTime: extracted.returnDepartureTime,
      suggestedPlaceNames: extracted.suggestedPlaceNames,
      selectedPlaceIds,
    };
  }

  // ─── generateTripItinerary (Prompt B pipeline) ──────────────────────────────

  /**
   * Pipeline sinh lịch trình AI:
   * 1. Gọi Groq Prompt B → nhận JSON lịch trình
   * 2. Parse → Insert TripDay + TripPlace
   * 3. Chuyển Trip → DRAFT
   * Nếu lỗi → GENERATION_FAILED + refund credit
   */
  async generateTripItinerary(tripId: number, dto: GenerateTripDto): Promise<void> {
    const timer = new PipelineTimer('GenerateTripPlan', this.logger);
    try {
      this.logger.log(`[generate] Trip #${tripId} — calling Groq Prompt B...`);

      // 0. Resolve selectedPlaceIds từ PlaceCache nếu có
      let selectedPlaces: Array<{
        id: number;
        googlePlaceId: string;
        name: string;
        formattedAddress?: string | null;
        latitude?: number | null;
        longitude?: number | null;
        types?: string | null;
      }> = [];

      if (dto.selectedPlaceIds && dto.selectedPlaceIds.length > 0) {
        const foundSelected = await this.prisma.placeCache.findMany({
          where: {
            googlePlaceId: { in: dto.selectedPlaceIds },
            businessStatus: { not: 'CLOSED_PERMANENTLY' },
          },
          select: {
            id: true,
            googlePlaceId: true,
            name: true,
            formattedAddress: true,
            latitude: true,
            longitude: true,
            types: true,
          },
        });
        selectedPlaces = foundSelected.map((p) => ({
          ...p,
          latitude: p.latitude ? parseFloat(String(p.latitude)) : null,
          longitude: p.longitude ? parseFloat(String(p.longitude)) : null,
        }));
        this.logger.log(
          `[generate] Trip #${tripId} — resolved ${selectedPlaces.length}/${dto.selectedPlaceIds.length} selected places from PlaceCache`,
        );
      }

      // 0.5. Pre-fetch real places từ Google Places theo điểm đến (Rule 1 & 5: pool động, kiểm tra toạ độ + không đóng cửa)
      let groundedPlaces: Array<{
        id: number;
        googlePlaceId: string;
        name: string;
        formattedAddress?: string | null;
        latitude?: number | null;
        longitude?: number | null;
        types?: string | null;
      }> = [];

      const dest = dto.destination?.trim();
      if (dest) {
        timer.start('t_grounding');
        try {
          const priorities = parsePriorities(dto.interests);
          const searchQueries: string[] = [
            `địa điểm du lịch nổi tiếng ${dest}`,
            `quán ăn ngon đặc sản ${dest}`,
          ];

          if (priorities.hasDining) {
            searchQueries.push(`quán ăn ngon đặc sản địa phương nổi tiếng ${dest}`);
            searchQueries.push(`nhà hàng ẩm thực chợ đêm ${dest}`);
          }
          if (priorities.hasPhotography) {
            searchQueries.push(`địa điểm check-in chụp ảnh sống ảo view đẹp ${dest}`);
            searchQueries.push(`quán cafe view đẹp chụp hình ngắm hoàng hôn ${dest}`);
          }
          if (priorities.hasRelaxation) {
            searchQueries.push(`quán cafe yên tĩnh view chill ngắm cảnh ${dest}`);
            searchQueries.push(`địa điểm thư giãn ngắm cảnh dạo mát ${dest}`);
          }
          if (priorities.hasCulture) {
            searchQueries.push(`bảo tàng di tích lịch sử văn hóa làng nghề ${dest}`);
            searchQueries.push(`đền chùa công trình kiến trúc di sản ${dest}`);
          }
          if (priorities.hasExperience) {
            searchQueries.push(`khu vui chơi giải trí hoạt động trải nghiệm ${dest}`);
            searchQueries.push(`tour trải nghiệm hoạt động ngoài trời ${dest}`);
          }
          if (priorities.hasSightseeing || priorities.isBalanced) {
            searchQueries.push(`danh lam thắng cảnh thiên nhiên đẹp ${dest}`);
          }
          if (priorities.isBalanced) {
            searchQueries.push(`quán cafe view đẹp ${dest}`);
          }

          this.logger.log(`[generate] Pre-fetching real places for destination: "${dest}" with ${searchQueries.length} tailored priority queries...`);

          const searchResults = await mapConcurrent(
            searchQueries,
            3,
            (query) => this.placesService.search(query, 8),
          );

          // Dung lượng pool động theo số ngày và sở thích (Rule 5)
          const targetCount = Math.max(16, (dto.numberOfDays ?? 3) * 6);
          const groundedMap = new Map<number, typeof groundedPlaces[0]>();

          for (const res of searchResults) {
            if (res.status === 'fulfilled' && res.value?.data) {
              for (const p of res.value.data) {
                const lat = p.latitude != null ? parseFloat(String(p.latitude)) : null;
                const lng = p.longitude != null ? parseFloat(String(p.longitude)) : null;
                // Rule: Tọa độ là số hữu hạn, latitude trong [-90, 90], longitude trong [-180, 180] (không loại chỉ vì giá trị bằng 0)
                const hasValidCoords =
                  lat != null &&
                  lng != null &&
                  !isNaN(lat) &&
                  !isNaN(lng) &&
                  isFinite(lat) &&
                  isFinite(lng) &&
                  lat >= -90 &&
                  lat <= 90 &&
                  lng >= -180 &&
                  lng <= 180;
                const isNotClosed = p.businessStatus !== 'CLOSED_PERMANENTLY';

                if (p.id && p.name && hasValidCoords && isNotClosed && !groundedMap.has(p.id)) {
                  groundedMap.set(p.id, {
                    id: p.id,
                    googlePlaceId: p.googlePlaceId,
                    name: p.name,
                    formattedAddress: p.formattedAddress,
                    latitude: lat,
                    longitude: lng,
                    types: Array.isArray(p.types) ? p.types.join(', ') : p.types,
                  });
                }
              }
            }
          }

          groundedPlaces = Array.from(groundedMap.values()).slice(0, targetCount);
          this.logger.log(`[generate] Successfully grounded ${groundedPlaces.length} real places with valid coordinates for "${dest}" (target: ${targetCount})`);
        } catch (groundErr: any) {
          this.logger.warn(`[generate] Pre-fetching grounded places failed: ${groundErr.message}. Continuing with fallback.`);
        } finally {
          timer.end('t_grounding');
        }
      }

      // Tất cả pool địa điểm thực tế đã biết (selected + grounded)
      const allKnownPlaces = [...selectedPlaces];
      for (const gp of groundedPlaces) {
        if (!allKnownPlaces.some((p) => p.id === gp.id || p.googlePlaceId === gp.googlePlaceId)) {
          allKnownPlaces.push(gp);
        }
      }

      // 1. Gọi Groq
      timer.start('t_groq_generation');
      const prompt = buildGenerateTripPrompt(dto, selectedPlaces, groundedPlaces);
      const raw = await this.groqService.jsonCompletion(prompt, 0.3);
      timer.end('t_groq_generation');

      const days = raw['days'] as Array<{
        dayNumber: number;
        title: string;
        places: Array<{
          orderIndex: number;
          itemType?: 'PLACE' | 'ACTIVITY';
          locationMode?: 'LINKED' | 'STAY_AT_PREVIOUS' | 'UNSPECIFIED';
          placeCacheId?: number | null;
          activityTitle?: string | null;
          aiPlaceName: string;
          aiDescription: string;
          arrivalTime?: string;
          duration?: number;
          estimatedCost?: number;
          transportation?: string;
        }>;
      }>;

      if (!days || !Array.isArray(days) || days.length === 0) {
        throw new Error('Groq trả về JSON không hợp lệ (thiếu days)');
      }

      this.logger.log(`[generate] Trip #${tripId} — received ${days.length} days from AI`);

      // 2. Insert TripDay + TripPlace trong transaction
      await this.prisma.$transaction(async (tx) => {
        timer.start('t_batch_place_resolution');
        // Ưu tiên 3: Batch query PlaceCache cho tất cả các điểm trong plan để tránh N roundtrips vào DB
        const allPlaceTerms: string[] = [];
        for (const d of days) {
          for (const p of d.places || []) {
            const raw = (p.aiPlaceName ?? '').trim();
            const norm = stripDiacritics(raw);
            if (norm && norm.length >= 3) {
              allPlaceTerms.push(norm);
            }
          }
        }

        const uniqueTerms = Array.from(new Set(allPlaceTerms));
        let preloadedPlaceCaches: Array<{
          id: number;
          name: string;
          types: string | null;
          searchText: string | null;
          formattedAddress: string | null;
        }> = [];
        if (uniqueTerms.length > 0) {
          preloadedPlaceCaches = await tx.placeCache.findMany({
            where: {
              businessStatus: { not: 'CLOSED_PERMANENTLY' },
              OR: uniqueTerms.map((term) => ({ searchText: { contains: term } })),
            },
            select: { id: true, name: true, types: true, searchText: true, formattedAddress: true },
          });
        }
        timer.end('t_batch_place_resolution');

        timer.start('t_db_save');
        const seenPlaceKeys = new Set<string>();

        for (const day of days) {
          let dayStartTime: Date | null = null;
          if (day.places && Array.isArray(day.places) && day.places.length > 0 && day.places[0].arrivalTime) {
            const match = String(day.places[0].arrivalTime).match(/(\d{1,2}):(\d{2})/);
            if (match) {
              dayStartTime = new Date(`2027-01-01T${match[1].padStart(2, '0')}:${match[2]}:00+07:00`);
            }
          }

          const tripDay = await tx.tripDay.create({
            data: {
              tripId,
              dayNumber: day.dayNumber,
              title: day.title,
              dayStartTime: dayStartTime ?? new Date('2027-01-01T08:00:00+07:00'),
              dismissedMealWarnings: [],
            },
          });

          let dayEstimatedCost = 0;
          if (day.places && Array.isArray(day.places)) {
            let currentDayOrder = 0;
            let previousPlaceInDay: {
              placeCacheId: number | null;
              aiPlaceName: string;
              isVerified: boolean;
              matchedTypes: string | null;
            } | null = null;

            for (const place of day.places) {
              const aiRawName = (place.aiPlaceName ?? '').trim();
              const aiNorm = stripDiacritics(aiRawName);
              if (!aiNorm && !place.placeCacheId && !place.activityTitle) continue;

              let itemType: 'PLACE' | 'ACTIVITY' =
                (place as any).itemType === 'ACTIVITY' ? 'ACTIVITY' : 'PLACE';
              let locationMode: 'LINKED' | 'STAY_AT_PREVIOUS' | 'UNSPECIFIED' =
                (place as any).locationMode === 'STAY_AT_PREVIOUS' ? 'STAY_AT_PREVIOUS' :
                (place as any).locationMode === 'UNSPECIFIED' ? 'UNSPECIFIED' : 'LINKED';
              let activityTitle: string | null =
                (place as any).activityTitle || (itemType === 'ACTIVITY' ? aiRawName || null : null);

              // 1. Ràng buộc: PLACE chỉ được dùng LINKED
              if (itemType === 'PLACE') {
                locationMode = 'LINKED';
                activityTitle = null;
              }

              let placeCacheId: number | null = null;
              let finalPlaceName = aiRawName;
              let isVerified = false;
              let matchedTypes: string | null = null;

              // 2. Xử lý theo từng locationMode
              if (locationMode === 'STAY_AT_PREVIOUS') {
                // Nghỉ tại địa điểm ngay trước đó
                if (previousPlaceInDay && previousPlaceInDay.placeCacheId) {
                  placeCacheId = previousPlaceInDay.placeCacheId;
                  finalPlaceName = previousPlaceInDay.aiPlaceName;
                  isVerified = previousPlaceInDay.isVerified;
                  matchedTypes = previousPlaceInDay.matchedTypes;
                } else {
                  // Không xác định được điểm trước đó -> chuyển sang UNSPECIFIED
                  locationMode = 'UNSPECIFIED';
                  placeCacheId = null;
                  finalPlaceName = 'Chưa chốt địa điểm';
                  isVerified = false;
                }
              } else if (locationMode === 'UNSPECIFIED') {
                // Khoảng thời gian tự do, chưa chốt nơi đến
                placeCacheId = null;
                isVerified = false;
                finalPlaceName = 'Chưa chốt địa điểm';
                if (!activityTitle) {
                  activityTitle = aiRawName || 'Thời gian tự do khám phá';
                }
              } else {
                // LINKED: Bắt buộc kiểm tra ID trong danh sách ứng viên
                const matchResult = resolveAiPlaceCandidate(
                  place,
                  allKnownPlaces,
                  preloadedPlaceCaches,
                  dest,
                );

                if (matchResult.isVerified && matchResult.matchedPlace) {
                  placeCacheId = matchResult.matchedPlace.id;
                  finalPlaceName = matchResult.matchedPlace.name || aiRawName;
                  matchedTypes = matchResult.matchedTypes;
                  isVerified = true;
                } else {
                  // ID sai hoặc không hợp lệ -> tìm ứng viên thay thế phù hợp trong pool
                  const arrivalHour = place.arrivalTime ? parseInt(place.arrivalTime.split(':')[0], 10) : 12;
                  const candidateReplacement = allKnownPlaces.find((cand) => {
                    if (seenPlaceKeys.has(`id:${cand.id}`)) return false;
                    const typesStr = (cand.types || '').toLowerCase();
                    if (arrivalHour < 10) {
                      return typesStr.includes('cafe') || typesStr.includes('restaurant') || typesStr.includes('food') || typesStr.includes('bakery');
                    } else if (arrivalHour >= 11 && arrivalHour <= 13) {
                      return typesStr.includes('restaurant') || typesStr.includes('food');
                    } else if (arrivalHour >= 14 && arrivalHour <= 17) {
                      return typesStr.includes('attraction') || typesStr.includes('interest') || typesStr.includes('museum') || typesStr.includes('park') || typesStr.includes('cafe');
                    } else if (arrivalHour >= 18 && arrivalHour <= 21) {
                      return typesStr.includes('restaurant') || typesStr.includes('food') || typesStr.includes('market');
                    }
                    return true;
                  }) || allKnownPlaces.find((cand) => !seenPlaceKeys.has(`id:${cand.id}`));

                  if (candidateReplacement) {
                    placeCacheId = candidateReplacement.id;
                    finalPlaceName = candidateReplacement.name || aiRawName;
                    matchedTypes = candidateReplacement.types ?? null;
                    isVerified = true;
                    this.logger.log(`[generate] Đã thay thế địa điểm không hợp lệ "${aiRawName}" bằng ứng viên xác thực "${finalPlaceName}" (ID ${placeCacheId})`);
                  } else {
                    // Không tìm được ứng viên thật phù hợp: không lưu PLACE thiếu xác minh
                    itemType = 'ACTIVITY';
                    locationMode = 'UNSPECIFIED';
                    placeCacheId = null;
                    finalPlaceName = 'Chưa chốt địa điểm';
                    activityTitle = activityTitle || 'Thời gian tự do trải nghiệm';
                    isVerified = false;
                  }
                }
              }

              // Deduplication Guard: Ngăn chặn trùng lặp cùng 1 địa điểm qua nhiều ngày (không áp dụng cho STAY_AT_PREVIOUS)
              if (placeCacheId && locationMode !== 'STAY_AT_PREVIOUS') {
                const isLodging = matchedTypes?.toLowerCase().includes('lodging') || matchedTypes?.toLowerCase().includes('hotel');
                const dedupKey = `id:${placeCacheId}`;
                if (!isLodging && seenPlaceKeys.has(dedupKey)) {
                  this.logger.warn(`[generate] Bỏ qua địa điểm trùng lặp "${finalPlaceName}" trong Ngày ${day.dayNumber}`);
                  continue;
                }
                seenPlaceKeys.add(dedupKey);
              }

              // 4. Override chi phí thực tế theo loại hình địa điểm (Type-based cost config)
              const finalEstimatedCost = locationMode === 'UNSPECIFIED'
                ? 0
                : estimateCostForType(
                    matchedTypes,
                    dto.numberOfPeople ?? 2,
                    finalPlaceName,
                  );
              dayEstimatedCost += finalEstimatedCost;

              await tx.tripPlace.create({
                data: {
                  tripDayId: tripDay.id,
                  tripId,
                  itemType,
                  locationMode,
                  activityTitle,
                  orderIndex: currentDayOrder++,
                  placeCacheId,
                  aiPlaceName: finalPlaceName,
                  aiDescription: place.aiDescription,
                  arrivalTime: place.arrivalTime ? new Date(`2027-01-01T${place.arrivalTime}:00+07:00`) : null,
                  duration: place.duration ?? (itemType === 'ACTIVITY' ? 60 : 90),
                  estimatedCost: finalEstimatedCost,
                  transportation: place.transportation ?? null,
                  isVerified,
                },
              });

              previousPlaceInDay = {
                placeCacheId,
                aiPlaceName: finalPlaceName,
                isVerified,
                matchedTypes,
              };
            }
          }

          // Cập nhật tổng chi phí ước tính của ngày vào TripDay
          if (dayEstimatedCost > 0) {
            await tx.tripDay.update({
              where: { id: tripDay.id },
              data: { estimatedCost: dayEstimatedCost },
            });
          }
        }

        // 3. Chuyển trip → DRAFT
        await tx.trip.update({
          where: { id: tripId },
          data: { status: 'DRAFT' },
        });
        timer.end('t_db_save');
      }, {
        maxWait: 15000,
        timeout: 60000,
      });

      timer.logMetrics({ tripId, daysCount: days.length });
      this.logger.log(`[generate] Trip #${tripId} → DRAFT (${days.length} days, AI pipeline grounded with Google Places)`);

      // Log AI recommendation
      await this.prisma.aIRecommendationLog.create({
        data: {
          userId: (await this.prisma.trip.findUnique({ where: { id: tripId } }))!.userId,
          tripId,
          action: 'GENERATE_TRIP',
          prompt: JSON.stringify(dto),
          response: JSON.stringify(raw),
          success: true,
        },
      });
    } catch (err: any) {
      this.logger.error(`[generate] Trip #${tripId} → GENERATION_FAILED: ${err.message}`);

      await this.prisma.trip.update({
        where: { id: tripId },
        data: { status: 'GENERATION_FAILED' },
      });

      // Refund credit
      const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
      if (trip) {
        await this.prisma.user.update({
          where: { id: trip.userId },
          data: { remainingTrips: { increment: 1 } },
        });
        this.logger.log(`[generate] Refunded 1 credit to user #${trip.userId}`);
      }

      // Log failure
      await this.prisma.aIRecommendationLog.create({
        data: {
          userId: trip?.userId ?? 0,
          tripId,
          action: 'GENERATE_TRIP',
          prompt: JSON.stringify(dto),
          success: false,
          errorMessage: err.message,
        },
      });
    }
  }
}
