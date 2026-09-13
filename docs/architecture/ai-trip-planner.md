# Kiến trúc AI Module (v6) — Groq + Google Places

Hệ thống lập kế hoạch du lịch tự động kết hợp LLM (Groq) và dữ liệu thực tế (Google Places).

---

## 1. Files & Responsibilities

| File | Vai trò |
|------|---------|
| `ai.controller.ts` | Hai controller: `AiTripsController` (`/ai/trips`) và `AiConversationsController` (`/ai/conversations`) |
| `ai-trip-planner.service.ts` | Credit atomic deduction, `buildTripDraft` (Prompt A + cache) |
| `ai-conversation.service.ts` | `sendMessage` — free chat (Prompt D 2-step) và trip-edit (Prompt E + Prompt C) |
| `ai-cleanup.service.ts` | Cron mỗi 5 phút dọn trip kẹt `GENERATING` quá 3 phút, refund credit |
| `groq.service.ts` | Wrapper Groq API — retry 429 (max 3 lần, exponential backoff), timeout 30s, default model `llama-3.3-70b-versatile`, `jsonCompletion()` parse JSON tự động từ response |
| `constants/credit-costs.ts` | Bảng chi phí credit cho từng action |
| `dto/` | DTOs: `GenerateTripDto`, `BuildTripDraftDto`, `AddSuggestedPlacesDto`, `CreateTripSuggestionDto`, `UpdateSuggestionStatusDto` |

---

## 2. API Endpoints (14 endpoints + 1 cron)

Prefix base: `/api/v1`

| Method | Path | Mô tả | Quyền |
|--------|------|-------|-------|
| POST | `/ai/trips/generate-trip` | Sinh lịch trình AI (202 Accepted, async pipeline) | user/owner |
| GET | `/ai/trips/generate-trip/:tripId/status` | Poll trạng thái quá trình tạo trip | user/owner |
| GET | `/ai/trips/:tripId` | **Lấy chi tiết lịch trình** (kèm days, places, placeCache, photos, members) | member/owner |
| PATCH | `/ai/trips/:tripId/confirm-plan` | Chốt kế hoạch DRAFT → PLANNING | owner |
| POST | `/ai/conversations` | Tạo conversation mới (nhận `title?`, `tripId?` để gắn với chuyến đi) | user |
| POST | `/ai/conversations/:id/messages` | Gửi message (tự detect free chat hoặc trip-edit qua `tripId`; tự update DB) | owner nếu có tripId |
| GET | `/ai/conversations/:id` | Xem chi tiết & lịch sử chat | user |
| GET | `/ai/conversations` | Danh sách conversations của user | user |
| POST | `/ai/conversations/:id/build-trip-draft` | Trích xuất context chat → Form bridge | owner |
| POST | `/ai/trips/:tripId/suggestions` | Thành viên tạo góp ý | member/owner |
| GET | `/ai/trips/:tripId/suggestions?status=PENDING` | Xem danh sách góp ý | member/owner |
| DELETE | `/ai/trips/:tripId/suggestions/:id` | Rút lại góp ý (PENDING only) | tác giả suggestion |
| PATCH | `/ai/trips/:tripId/suggestions/:id/status` | Đánh dấu APPLIED/DISMISSED | owner |
| POST | `/ai/trips/:tripId/add-suggested-places` | Thêm place từ gợi ý chat vào lịch trình | owner |
| — | Cron `cleanupStuckTrips` | Dọn trip kẹt GENERATING > 3 phút (mỗi 5 phút) | — |

---

## 3. Flow Tổng Quan — Generate Trip (Prompt B Pipeline)

Hệ thống hỗ trợ sinh lịch trình thông minh dựa trên thông tin chi tiết người dùng cung cấp qua `GenerateTripDto`:

### DTO Input (`GenerateTripDto`)
- `destination`: Tên điểm đến (ví dụ: "Đà Lạt", "Phú Quốc").
- `numberOfDays`: Số ngày (1–14).
- `numberOfPeople`: Số người tham gia.
- `budget`: Ngân sách dự kiến (VND).
- `interests`: Mảng sở thích (ví dụ: `["Ẩm thực", "Cafe", "Thiên nhiên"]`).
- `travelCompanion`: Đối tượng đồng hành (`SOLO`, `COUPLE`, `FRIENDS`, `FAMILY_WITH_KIDS`, `FAMILY_WITH_ELDERLY`).
- `startDate`: Ngày bắt đầu chuyến đi (tự động tính `endDate = startDate + numberOfDays - 1`).
- `transportations`: Danh sách phương tiện di chuyển đa chọn (`PLANE`, `CAR`, `TRAIN`, `MOTORBIKE`, `BUS`, `WALK`).

### Prompt B Rules
- Phân bổ lịch trình hợp lý theo số ngày và khung giờ (`08:00`, `11:30`, `15:00`...).
- **Quy tắc đối tượng**: Giảm tải độ dốc và số điểm di chuyển nếu có trẻ nhỏ/người già; ưu tiên điểm lãng mạn cho cặp đôi; hoạt động trải nghiệm năng động cho nhóm bạn.
- **Phương tiện**: Lồng ghép hợp lý các phương tiện được chọn (ví dụ: Máy bay chặng dài, xe máy/đi bộ trong nội thành).

### Async Pipeline
- Request → trừ credit atomic → tạo `Trip` status `GENERATING` → trả `202 Accepted + tripId`.
- Gọi hàm `generateTripItinerary()` chạy ngầm: Groq Prompt B sinh JSON `{ "days": [...] }` → Transaction lưu `TripDay` & `TripPlace` → cập nhật status `DRAFT`.
- FE poll `/ai/trips/generate-trip/:tripId/status`. Khi status `DRAFT`, tự động điều hướng sang màn hình chi tiết `/trip/:tripId`.
- Nếu lỗi → đổi status `GENERATION_FAILED` + tự động hoàn credit (refund).
- **Cron cleanup**: Trip stuck `GENERATING` > 3 phút → cron dọn và refund 1 credit.

---

## 4. Trip Status Flow & Giao Diện Tương Ứng

```
GENERATING (Polling) → DRAFT (Xem & Sửa AI) → PLANNING (Chốt kế hoạch) → COMPLETED
                          ↓                           ↓
                    Chỉnh sửa cùng AI          Thành viên góp ý
```

| Status | Quyền Owner | Giao diện Frontend tương ứng |
|--------|-------------|------------------------------|
| `GENERATING` | Xem màn hình chờ tạo chuyến | Màn hình loader + hiển thị thời gian chờ |
| `DRAFT` | Xem timeline nháp, Chat-edit (Prompt E), Bấm chốt kế hoạch | **DRAFT View**: Lộ trình nét đứt, timeline AI Insight, hộp tổng chi phí dự kiến, nút *"Chỉnh sửa bằng AI"* mở Chat Drawer và nút *"Đồng ý với kế hoạch"* |
| `PLANNING` | Xem kế hoạch chính thức, sửa tiếp nếu cần, duyệt góp ý | **PLANNING View**: Ảnh bìa tour, các tab (Timeline, Thành viên, Chi phí, Ghi chú), danh sách địa điểm có ảnh thực tế |

**`confirm-plan`**: `PATCH /ai/trips/:tripId/confirm-plan` → Chuyển DRAFT sang PLANNING.
- Guard: Chỉ owner mới được chốt. Trip phải đang ở DRAFT (không cho confirm lại nhiều lần).

---

## 5. Chat Flow & Tự Động Đồng Bộ Lịch Trình (sendMessage)

```
POST /ai/conversations/:id/messages
         ↓
  conversation.tripId?
     ├── null  → Free Chat (Prompt D)
     └── set   → Trip Edit (Prompt E, owner only)
                    ├── DRAFT    → Prompt E
                    └── PLANNING → Prompt E + Prompt C (suggestion context)
                    ↓
              Groq trả về JSON { "days": [...] }
                    ↓
              TỰ ĐỘNG CẬP NHẬT DATABASE (TripDay & TripPlace)
```

### Prompt D — Free Chat (2-step)
1. **Step 1** (temp=0.3, JSON mode): Phân tích intent — `needsPlaces: boolean`, `queries: string[]`, `destination: string|null`, `directAnswer: boolean`.
2. **Step 1.5**: Nếu `needsPlaces=true && queries.length > 0` → `Promise.allSettled` search qua `PlacesService.search(q, 4)`. Dedup by `id`, lấy tối đa **8 places**.
3. **Step 2** (temp=0.7): Groq viết response CHỈ dùng địa điểm thật từ bước 1.5.
4. **Fallback**: Nếu `needsPlaces=false` → dùng `buildDirectAnswerPrompt()` 1 bước (temp=0.7).
5. Lưu `Message.suggestedPlaces` với `placeCacheId` + `googlePlaceId` thật.
6. **History window**: Lấy **10 message gần nhất** (skip 1 user message vừa thêm).

### Prompt E — Trip Edit & Auto Database Sync
- Chỉ owner. Guard: `trip.userId !== userId` → 403.
- **Trip context format**: Text outline (Tên place + googlePlaceId), không gửi full JSON — giảm token.
- Khi PLANNING: append Prompt C block (danh sách `TripSuggestion` đang `PENDING`).
- Groq trả về lời giải thích kèm khối JSON lịch trình mới đã cập nhật:
  ```json
  { "days": [...] }
  ```
- **Cơ chế Tự Động Cập Nhật Database**:
  - `sendTripEditMessage()` tự động trích xuất JSON lịch trình từ phản hồi của Groq.
  - Thực hiện một Prisma `$transaction`:
    1. Xóa các `TripDay` cũ của trip (kéo theo xóa cascade các `TripPlace` cũ).
    2. Tạo lại các `TripDay` mới theo cấu trúc ngày AI trả về.
    3. Tạo các `TripPlace` mới kèm thứ tự `orderIndex`, giờ đến `arrivalTime`, mô tả, chi phí và liên kết `placeCacheId` (nếu có `googlePlaceId`).
  - Ghi log cập nhật thành công.
  - Khi người dùng đóng Chat Drawer trên Web, Timeline tự động gọi lại `GET /ai/trips/:tripId` và hiển thị lịch trình mới đã được AI chỉnh sửa ngay lập tức!

---

## 6. Build Trip Draft (Chat → Form Bridge)

```
POST /ai/conversations/:id/build-trip-draft
         ↓
  conversation.extractedDestination cached?
     ├── YES → trả destination + budget (interests/days/people = null ở cache hit)
     └── NO  → Prompt A (temp=0.2, JSON mode) → lưu extracted* vào Conversation
         ↓
  Merge selectedPlaceIds (DTO) + googlePlaceId từ message.suggestedPlaces
  Dedup Set → trả TripDraftResponse cho FE pre-fill form
```

> **Lưu ý cache hit**: Khi `extractedDestination` đã có, chỉ restore được `destination` và `budget`.
> `interests`, `numberOfDays`, `numberOfPeople`, `travelCompanion` sẽ là `null` (không lưu trong DB).
> Gọi lại endpoint (force miss) bằng cách xóa `extractedDestination` nếu cần full data.

### Prompt A output fields
```json
{
  "destination": "string | null",
  "budget": "number | null",
  "interests": "string[] | null",
  "numberOfDays": "number | null",
  "numberOfPeople": "number | null",
  "travelCompanion": "SOLO | COUPLE | FRIENDS | FAMILY_WITH_KIDS | FAMILY_NO_KIDS | FAMILY_WITH_ELDERLY | null",
  "suggestedPlaceNames": "string[]"
}
```

### `extractedCategory` lưu gì?
`interests` (array) được join thành string rồi lưu vào `extractedCategory` (VD: `"ẩm thực, thiên nhiên, cafe"`).

---

## 7. TripSuggestion — CRUD & Status

### 3 loại góp ý hợp lệ

| tripPlaceId | placeCacheId | Ý nghĩa |
|-------------|-------------|---------|
| ✅ | ❌ | Góp ý cho place đã có trong trip |
| ❌ | ✅ | Gợi ý thêm place mới vào trip |
| ❌ | ❌ | Comment/ý tưởng chung |
| ✅ | ✅ | ❌ KHÔNG HỢP LỆ (400) |

### Rate limit & lifecycle
- Tối đa **10 suggestion PENDING** per user per trip (thay cho unique constraint cũ → bỏ unique).
- Member chỉ `DELETE` được suggestion của chính mình khi còn `PENDING` → 400 nếu đã xử lý.
- Owner `PATCH /status` → `APPLIED` hoặc `DISMISSED`. Status đã xử lý → không còn trong Prompt C.
- **`verifyTripMembership()`** trả về trip record (để tái dùng `trip.status`) — tránh query thêm lần 2.
- **`createSuggestion`** verify `tripPlaceId` thuộc trip này qua join `tripDay.tripId` (không phải `tripPlace.tripId` trực tiếp).

---

## 8. Cache 2 Tầng (Generate Trip)
- **Tầng 1 (Pool Cache)**: Key = `destination + sorted interests`. Chứa pool lớn địa điểm.
- **Tầng 2 (Query Cache)**: Key = `destination + raw query`. Fallback khi tầng 1 miss.
- **Eviction**: LRU Cache, giới hạn 200–500 entries, TTL 24h.

---

## 9. Credit / Quota

```typescript
CREDIT_COSTS = {
  GENERATE_TRIP: 1,
  REGENERATE_TRIP: 1,
  EDIT_MESSAGE: 0,         // dùng freeAIEditLimit
  BUILD_TRIP_DRAFT: 0,     // miễn phí
  ADD_SUGGESTED_PLACES: 0, // miễn phí
  SUGGESTION_STATUS: 0,    // miễn phí
}
```

- **Atomic deduction**: `updateMany({ where: { remainingTrips: { gte: cost } } })` — chống TOCTOU.
- **Auto-refund**: Cron `cleanupStuckTrips` refund nếu trip stuck → `GENERATION_FAILED`.
- **Double-refund guard**: Dùng `updateMany` với re-check `status=GENERATING` → chỉ 1 cron thắng.

---

## 10. Schema Changes (v6)

| Model | Thay đổi |
|-------|---------|
| `SuggestionStatus` | `ACCEPTED/REJECTED` → `APPLIED/DISMISSED` |
| `Conversation` | +`extractedDestination`, `extractedBudget`, `extractedCategory` |
| `Message` | +`suggestedPlaces Json?` |
| `TripSuggestion` | `placeCacheId` nullable, +`tripPlaceId Int?`, +`content String?`, bỏ unique constraint |
| `TripPlace` | +`suggestions TripSuggestion[]` (relation ngược) |

---

## 11. Các tối ưu đáng chú ý

- **Companion Rules**: Prompt phân biệt gia đình có trẻ nhỏ/người già, cặp đôi, nhóm bạn (generate-trip pipeline).
- **Location Bias Động**: Bán kính verify thay đổi theo loại điểm đến (generate-trip pipeline).
- **Compression Context**: Chat edit gửi outline text (~200 tokens) thay vì full JSON (~3000 tokens).
- **allSettled trong Free Chat**: `Promise.allSettled` cho từng search query — 1 query Google fail không block toàn bộ response.
- **`$transaction`**: `add-suggested-places` bọc transaction toàn bộ bulk insert — lỗi giữa chừng rollback hết.
- **History window**: Cả free chat và trip-edit đều lấy 10 message gần nhất. Dùng `skip: 1` để bỏ qua user message vừa insert (tránh gửi 2 lần vào prompt).
- **Cache hit limitation**: `build-trip-draft` cache chỉ lưu `destination + budget + category(string)`, không lưu `interests[]`, `numberOfDays`, `numberOfPeople` — FE nên hỏi lại user nếu cần những field này.

---

## 12. Hướng Dẫn Tích Hợp Auth Cho Module AI (Auth Migration Guide)

Hiện tại hệ thống chưa tích hợp Passport JWT, do đó `ai.controller.ts` đang dùng placeholder nội bộ:
```typescript
private getCurrentUserId(): number {
  return 3;
}
```

### Cách cập nhật code khi Auth hoàn thiện (3 bước nhanh chóng):

1. **Uncomment Import** ở đầu file `api/src/modules/ai/ai.controller.ts`:
   ```typescript
   import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
   import { CurrentUser } from '../../common/decorators/current-user.decorator';
   ```

2. **Gắn `@UseGuards(JwtAuthGuard)`** lên Controller:
   ```typescript
   @UseGuards(JwtAuthGuard)
   @Controller('ai/trips')
   export class AiTripsController { ... }

   @UseGuards(JwtAuthGuard)
   @Controller('ai/conversations')
   export class AiConversationsController { ... }
   ```

3. **Xóa `getCurrentUserId()` và dùng `@CurrentUser('id') userId: number`**:
   - Xóa bỏ method: `private getCurrentUserId(): number { return 3; }`
   - Trong các handler method, xóa dòng: `const userId = this.getCurrentUserId();`
   - Thêm param decorator trực tiếp vào method:
   ```typescript
   // TRƯỚC ĐÂY:
   @Post('generate-trip')
   async generateTrip(@Body() dto: GenerateTripDto) {
     const userId = this.getCurrentUserId();
     ...
   }

   // SAU KHI CÓ AUTH:
   @Post('generate-trip')
   async generateTrip(
     @CurrentUser('id') userId: number,
     @Body() dto: GenerateTripDto,
   ) {
     ...
   }
   ```

Chi tiết bảng tra cứu tất cả các endpoint và cấu hình Frontend xem tại: [`docs/architecture/auth-todo.md`](file:///d:/wego-plaform/wego-platform/docs/architecture/auth-todo.md).
