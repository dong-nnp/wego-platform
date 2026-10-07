# Kiến trúc AI Module — Groq + Google Places, Cascade Engine & Itinerary CRUD

Hệ thống lập kế hoạch du lịch tự động kết hợp LLM (Groq) và dữ liệu thực tế (Google Places).

---

## 1. Files & Responsibilities

| File | Vai trò |
|------|---------|
| `ai.controller.ts` | Hai controller: `AiTripsController` (`/ai/trips`) và `AiConversationsController` (`/ai/conversations`) |
| `ai-trip-planner.service.ts` | Credit atomic deduction, `buildTripDraft` (Prompt A + cache), pipeline sinh lịch trình (Prompt B), tra cứu địa điểm song song có kiểm soát |
| `ai-conversation.service.ts` | `sendMessage` & SSE streaming (`messages/stream`) — free chat (Prompt D 2-step) và trip-edit (Prompt E 3 nhánh: CLARIFY/SUGGESTION/EDIT, Prompt C, Undo snapshot) |
| `ai-rate-limiter.service.ts` | Quản lý hạn mức request AI (burst limiter, in-flight lock, daily quota) |
| `ai-cleanup.service.ts` | Cron mỗi 5 phút dọn trip kẹt `GENERATING` quá 3 phút, refund credit |
| `groq.service.ts` | Wrapper Groq API — retry 429 (max 3 lần, exponential backoff), timeout 60s, model mặc định `openai/gpt-oss-120b` (hỗ trợ Automatic Prefix Prompt Caching và In-memory TTL Response Cache), `jsonCompletion()` parse JSON tự động |
| `utils/itinerary-cascade.util.ts` | Thuật toán dồn giờ tuần tự (Deterministic Time Cascade), kiểm tra tràn ngày (Overflow Check) |
| `utils/concurrency.util.ts` | Điều phối bất đồng bộ `mapConcurrent(items, limit, fn)` (giới hạn 3 tác vụ song song) và `PipelineTimer` đo đạc thời gian từng giai đoạn |
| `utils/place-matcher.util.ts` | Thuật toán chuẩn hóa và khớp địa điểm chặt chẽ (whitelist validation, loại bỏ trùng lặp, chống hallucination) |
| `utils/stream-filter.util.ts` | Bộ lọc SSE stream thời gian thực, ngăn chặn rò rỉ cú pháp JSON thô ra UI chat |
| `constants/place-cost.config.ts` | Bảng giá quy chuẩn & hàm `estimateCostForType()` ước tính chi phí theo category Google Places & từ khóa tên |
| `constants/credit-costs.ts` | Bảng chi phí credit cho từng action |
| `types/ai-stream.types.ts` | Kiểu dữ liệu và SSE Stream Emitter cho luồng chat realtime |
| `dto/` | DTOs: `GenerateTripDto`, `BuildTripDraftDto`, `AddSuggestedPlacesDto`, `CreateTripSuggestionDto`, `UpdateSuggestionStatusDto`, `ApplyBatchSuggestionsDto`, `ApplyDayPlanDto`, `ApplyItineraryProposalDto`, `AddTripPlaceDto`, `UpdateTripPlaceDto`, `ReorderTripPlaceDto`, `DismissMealWarningDto` |

---

## 2. API Endpoints

Prefix base: `/api/v1`

### 2.1. AI Trips & Conversations Controller

| Method | Path | Mô tả | Quyền |
|--------|------|-------|-------|
| POST | `/ai/trips/generate-trip` | Sinh lịch trình AI (202 Accepted, async pipeline) | user/owner |
| GET | `/ai/trips/generate-trip/:tripId/status` | Poll trạng thái quá trình tạo trip | member/owner |
| GET | `/ai/trips/:tripId` | **Lấy chi tiết lịch trình** (kèm days, places, placeCache, photos, members, remainingTrips, isOwner) | member/owner |
| PATCH | `/ai/trips/:tripId/confirm-plan` | Chốt kế hoạch DRAFT → PLANNING | owner |
| POST | `/ai/conversations` | Tạo conversation mới (nhận `title?`, `tripId?` để gắn với chuyến đi) | user |
| POST | `/ai/conversations/:id/messages` | Gửi message (tự detect free chat hoặc trip-edit qua `tripId`; kiểm tra giới hạn `freeAIEditLimit`) | owner nếu có tripId |
| POST | `/ai/conversations/:id/messages/stream` | Stream tin nhắn chat AI thời gian thực (SSE) | owner nếu có tripId |
| GET | `/ai/conversations/:id` | Xem chi tiết & lịch sử chat | user |
| GET | `/ai/conversations` | Danh sách conversations của user | user |
| DELETE | `/ai/conversations/:id` | Xóa cuộc trò chuyện (chỉ cho free-chat, chặn xóa conversation gắn tripId) | user |
| POST | `/ai/conversations/:id/build-trip-draft` | Trích xuất context chat → Form bridge (có TTL in-memory cache 60s) | owner |
| POST | `/ai/trips/:tripId/convert-credit-to-edits` | Quy đổi 1 credit tạo chuyến (remainingTrips) thành +5 lượt chỉnh sửa AI | owner |
| POST | `/ai/trips/:tripId/suggestions` | Thành viên tạo góp ý | member/owner |
| GET | `/ai/trips/:tripId/suggestions?status=PENDING` | Xem danh sách góp ý | member/owner |
| DELETE | `/ai/trips/:tripId/suggestions/:id` | Rút lại góp ý (PENDING only) | tác giả suggestion |
| PATCH | `/ai/trips/:tripId/suggestions/:id/status` | Đánh dấu APPLIED/DISMISSED | owner |
| POST | `/ai/trips/:tripId/add-suggested-places` | Thêm place từ gợi ý chat vào lịch trình | owner |
| POST | `/ai/trips/:tripId/apply-batch-suggestions` | Áp dụng hàng loạt đề xuất địa điểm vào lịch trình | owner |
| POST | `/ai/trips/:tripId/apply-day-plan` | Áp dụng kế hoạch một ngày do AI đề xuất | owner |
| POST | `/ai/trips/:tripId/apply-itinerary-proposal` | Áp dụng toàn bộ lịch trình AI đề xuất (kèm optimistic OCC baseDayVersion) | owner |
| POST | `/ai/trips/:tripId/days/:dayId/places` | Thêm địa điểm thủ công vào ngày + cascade dồn giờ | owner |
| PATCH | `/ai/trips/:tripId/places/reorder` | Đổi thứ tự địa điểm / chuyển ngày (two-phase indexing) + cascade | owner |
| PATCH | `/ai/trips/:tripId/places/:placeId` | Sửa chi tiết địa điểm (update dayStartTime nếu index 0) + cascade | owner |
| DELETE | `/ai/trips/:tripId/places/:placeId` | Xóa địa điểm khỏi ngày (re-index 0..n-1) + cascade | owner |
| PATCH | `/ai/trips/:tripId/days/:dayId/dismiss-meal-warning` | Bỏ qua cảnh báo bữa ăn (sáng/trưa/tối) của ngày | owner |
| POST | `/ai/trips/:tripId/messages/:messageId/undo-edit` | Hoàn tác (Undo) lịch trình về snapshot trước khi AI sửa (hoàn lại 1 lượt edit) | owner |
| — | Cron `cleanupStuckTrips` | Dọn trip kẹt GENERATING > 3 phút (mỗi 5 phút) | — |

### 2.2. Core Trips & Expenses Module (`/trips`)

| Method | Path | Mô tả | Quyền |
|--------|------|-------|-------|
| GET | `/trips` | Lấy danh sách chuyến đi của tôi (lọc theo role ALL/OWNER/MEMBER, status, phân trang `page` & `limit`) | user |
| PATCH | `/trips/:tripId` | Cập nhật thông tin cơ bản chuyến đi (title, dates, budget, visibility, status) | owner |
| PATCH | `/trips/:tripId/complete` | Đánh dấu hoàn thành chuyến đi (`PLANNING` → `COMPLETED`) | owner |
| DELETE | `/trips/:tripId` | Xóa vĩnh viễn chuyến đi (transaction all-or-nothing dọn sạch Message, Conversation, Places, Days, Members) | owner |
| POST | `/trips/:tripId/days` | Thêm một ngày mới vào cuối lịch trình | owner |
| DELETE | `/trips/:tripId/days/:dayId` | Xóa một ngày và tự động dồn `dayNumber` các ngày sau lên | owner |
| POST | `/trips/:tripId/invites` | Tạo link mời và mã QR cho chuyến đi (mặc định 7 ngày) | owner |
| GET | `/trips/:tripId/invites` | Lấy danh sách link mời đang active kèm QR code | owner |
| DELETE | `/trips/:tripId/invites/:inviteId` | Thu hồi / hủy link mời | owner |
| GET | `/trips/invites/:token` | Xem trước tóm tắt chuyến đi qua link mời (Công khai, không cần đăng nhập) | public |
| POST | `/trips/invites/:token/accept` | Chấp nhận tham gia chuyến đi | user |
| GET | `/trips/:tripId/members` | Xem danh sách thành viên chuyến đi (Owner + Members) | member/owner |
| DELETE | `/trips/:tripId/members/:memberId` | Xóa thành viên khỏi chuyến đi | owner |
| POST | `/trips/:tripId/leave` | Thành viên tự rời khỏi chuyến đi | member |
| GET | `/trips/:tripId/expenses` | Lấy danh sách chi phí thực tế và tổng kết chi tiêu của chuyến đi | member/owner |
| POST | `/trips/:tripId/expenses` | Thêm một khoản chi tiêu mới (phân loại: FOOD, TRANSPORT, LODGING...) | member/owner |
| PATCH | `/trips/:tripId/expenses/:expenseId` | Sửa khoản chi tiêu (chỉ người tạo hoặc owner) | member/owner |
| DELETE | `/trips/:tripId/expenses/:expenseId` | Xóa khoản chi tiêu (chỉ người tạo hoặc owner) | member/owner |

### 2.3. Places & Users Utility Extensions

| Method | Path | Mô tả | Quyền |
|--------|------|-------|-------|
| POST | `/places/:id/favorite` | Lưu hoặc bỏ lưu địa điểm yêu thích (Toggle, chấp nhận placeCacheId số hoặc googlePlaceId chuỗi) | user |
| GET | `/users/me/favorites` | Lấy danh sách địa điểm yêu thích của tôi kèm phân trang | user |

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
6. **History window**: Lấy **6 message gần nhất** (`take: 7`, `skip: 1` user message vừa thêm) — giữ 3 cặp Q&A giúp tiết kiệm tokens đáng kể.

### Prompt E — Trip Edit & Auto Database Sync
- **Model**: `openai/gpt-oss-120b` trên Groq.
- **Tối ưu Automatic Prompt Caching (Prefix Caching)**:
  - Toàn bộ hướng dẫn tĩnh (~800 tokens gồm nguyên tắc, quy tắc 3 nhánh, format JSON) được đặt ở **đầu prompt**.
  - Phần dữ liệu động (`tripContext` và `suggestionContextBlock`) được đặt ở **cuối cùng**.
  - Kết quả: Prefix tĩnh được Groq cache 100%, giảm 50% chi phí token và giảm tối đa độ trễ TTFT.
- Chỉ owner. Guard: `trip.userId !== userId` → 403.
- **Phân loại phản hồi 3 nhánh**:
  1. **NHÁNH CLARIFY** (Hỏi lại làm rõ — KHÔNG xuất JSON, KHÔNG sửa DB): Áp dụng khi câu lệnh mơ hồ hoặc thiếu thông tin bắt buộc (VD: "muốn xuất phát trễ" nhưng chưa nói mấy giờ). AI chỉ hỏi lại lịch sự 1-2 câu.
  2. **NHÁNH SUGGESTION / PROPOSAL** (Gợi ý hoặc Đề xuất quy mô lớn — KHÔNG xuất JSON, KHÔNG sửa DB): Tư vấn gợi ý quán ăn, hoặc đề xuất tạo lại toàn bộ 1 ngày (rủi ro cao). AI giải thích bằng văn bản và hỏi xác nhận: *"Bạn có đồng ý áp dụng phương án này cho Ngày X không?"*.
  3. **NHÁNH EDIT** (Áp dụng thay đổi — XUẤT BLOCK JSON & CẬP NHẬT DB): Khi yêu cầu cụ thể rõ ràng ("bắt đầu lúc 11h trưa", "bỏ quán X", "thêm quán cafe Y") HOẶC khi user đã chốt xác nhận ("Đồng ý", "Chọn quán 2", "Áp dụng đi").
- **Phân biệt phạm vi**:
  - *Sở thích toàn chuyến (Trip-wide Preference)*: "tôi không ăn sáng", "tôi ăn chay" → Áp dụng đồng bộ cho tất cả các ngày trong chuyến.
  - *Hành động 1 lần (Single-day Action)*: "ngày 2 không ăn trưa", "bỏ cafe sáng ngày 1" → Chỉ thay đổi trên đúng ngày đó.
- **Cơ chế Tự Động Cập Nhật Database & Snapshot Hoàn Tác (Undo)**:
  - `sendTripEditMessage()` tự động trích xuất JSON lịch trình từ phản hồi của Groq.
  - Thực hiện một Prisma `$transaction`:
    1. **Lưu Snapshot**: Lưu toàn bộ các ngày và địa điểm hiện tại vào `Message.itinerarySnapshot` trước khi xóa/sửa.
    2. **Xóa `TripDay` cũ** (kéo theo xóa cascade các `TripPlace` cũ).
    3. **Tạo lại các `TripDay` mới**: Giữ `dayStartTime` nếu AI cập nhật mốc xuất phát cụ thể, và bảo lưu `dismissedMealWarnings`.
    4. **Tạo các `TripPlace` mới**: Kèm thứ tự `orderIndex`, giờ đến `arrivalTime`, thời lượng `duration`, mô tả, chi phí và liên kết `placeCacheId`.
    5. **Cascade dồn giờ**: Chạy `cascadePlacesInDay` để chuẩn hóa arrivalTime toán học cho toàn bộ các ngày.
- **Cơ chế Hoàn tác (Undo)**:
  - Endpoint: `POST /ai/trips/:tripId/messages/:messageId/undo-edit`.
  - **Ràng buộc an toàn dữ liệu**: Chỉ cho phép hoàn tác tin nhắn edit **mới nhất** (`latestEdit.id === messageId`) để tránh ghi đè làm mất các chỉnh sửa mới hơn.
  - Tái tạo lại chính xác các ngày và địa điểm từ `itinerarySnapshot`.
  - Xóa `itinerarySnapshot` của message về `null` sau khi hoàn tác thành công để ngăn chặn việc hoàn tác lặp lại.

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
  "transportations": "string[] | null",
  "arrivalTime": "string | null",
  "returnDepartureTime": "string | null",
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

## 8. Itinerary CRUD & Deterministic Time Cascade Engine

Hệ thống cung cấp bộ API CRUD trực tiếp cho địa điểm trên lịch trình kết hợp thuật toán dồn giờ tự động (`cascadePlacesInDay` trong `itinerary-cascade.util.ts`), giúp đảm bảo dòng thời gian luôn chính xác theo chuỗi toán học.

### Các thao tác CRUD địa điểm:
1. **Thêm địa điểm (`POST /ai/trips/:tripId/days/:dayId/places`)**:
   - Chèn vào vị trí `targetIndex` (mặc định chèn cuối ngày).
   - Nếu chèn ở vị trí `0` kèm `arrivalTime` → tự động cập nhật `dayStartTime` cho ngày đó.
   - Gọi `cascadePlacesInDay(tx, dayId, targetIndex)` để dồn giờ các điểm phía sau.
2. **Đổi thứ tự / Di chuyển ngày (`PATCH /ai/trips/:tripId/places/reorder`)**:
   - **Cùng ngày**: Di chuyển giữa các vị trí trong ngày.
     - *Kỹ thuật Two-Phase Indexing*: Để tránh vi phạm unique constraint `@@unique([tripDayId, orderIndex])` của PostgreSQL/Prisma, hệ thống gán `orderIndex` tạm thành số âm (`-(i + 1)`), sau đó mới gán lại `orderIndex` chuẩn `0..n-1`.
     - Cascade lại toàn bộ giờ trong ngày từ `dayStartTime` (`fromOrderIndex = 0`).
   - **Khác ngày**: Di chuyển địa điểm sang ngày đích `targetDayId`. Re-index cả ngày nguồn và ngày đích bằng two-phase indexing, đồng thời cascade lại thời gian của cả 2 ngày.
3. **Cập nhật địa điểm (`PATCH /ai/trips/:tripId/places/:placeId`)**:
   - Cho phép sửa: `aiPlaceName`, `aiDescription`, `duration`, `estimatedCost`, `transportation`, `note`, `placeCacheId`, `arrivalTime`.
   - Nếu sửa `arrivalTime` của điểm đầu ngày (`orderIndex: 0`) → tự động đồng bộ sang `dayStartTime` của ngày.
   - Nếu có thay đổi `arrivalTime` hoặc `duration` → cascade dồn giờ cho các điểm phía sau (`fromOrderIndex = place.orderIndex + 1`).
4. **Xóa địa điểm (`DELETE /ai/trips/:tripId/places/:placeId`)**:
   - Xóa `TripPlace` khỏi DB.
   - Đánh số lại các điểm còn lại liên tục từ `0..n-1` (dùng two-phase indexing âm/dương).
   - Cascade dồn giờ từ vị trí bị xóa trở đi.
5. **Bỏ qua cảnh báo bữa ăn (`PATCH /ai/trips/:tripId/days/:dayId/dismiss-meal-warning`)**:
   - Khi người dùng chủ động bỏ bữa (sáng/trưa/tối) hoặc không muốn thấy thông báo thiếu bữa ăn, hệ thống lưu mã bữa (`BREAKFAST`, `LUNCH`, `DINNER`) vào mảng `TripDay.dismissedMealWarnings`.

### Thuật toán Deterministic Time Cascade (`cascadePlacesInDay`):
- **Mốc neo bắt đầu (`cursor`)**:
  - Nếu `fromOrderIndex === 0`: Lấy từ `TripDay.dayStartTime` (nếu chưa có thì mặc định `08:00`).
  - Nếu `fromOrderIndex > 0`: Lấy từ điểm đứng trước (`prevPlace.arrivalTime + prevDuration + 20 phút di chuyển`).
- **Buffer di chuyển**: Cố định **20 phút** giữa 2 địa điểm liên tiếp.
- **Kiểm tra tràn ngày (Overflow Check)**:
  - Nếu là **ngày cuối cùng** của chuyến và chuyến có `returnDepartureTime` (giờ xuất phát về): Cảnh báo nếu điểm cuối kết thúc sau ngưỡng `returnDepartureTime - 120 phút` (cần ít nhất 2 tiếng trước giờ về để kịp di chuyển/check-in).
  - Với các ngày bình thường: Cảnh báo nếu hoạt động kết thúc sau `22:30`.

---

## 9. Rule-based Cost Estimation (`place-cost.config.ts`)

Thay vì để AI tự bịa chi phí tùy tiện, hệ thống áp dụng bộ quy tắc tính chi phí chuẩn xác dựa trên danh mục (`types`) của Google Places và số lượng người tham gia (`numberOfPeople`):

| Loại hình địa điểm | Khoảng giá cơ bản (VND / người) | Ghi chú |
|---|---|---|
| Nhà hàng (`restaurant`) | 120.000 – 250.000 | Bữa trưa/tối tiêu chuẩn |
| Hải sản (`seafood_restaurant`) | 250.000 – 450.000 | Ưu tiên từ khóa "hải sản", "seafood" |
| Quán ăn bình dân (`food`) | 80.000 – 180.000 | Cơm, phở, bún... |
| Cafe / Trà sữa (`cafe`, `coffee_shop`, `bakery`) | 35.000 – 65.000 | Đồ uống giải khát |
| Quán Bar / Club (`bar`, `night_club`) | 120.000 – 500.000 | Hoạt động đêm |
| Khu vui chơi lớn (`amusement_park`, `theme_park`) | 600.000 – 950.000 | Ưu tiên từ khóa "VinWonders", "Bà Nà", "Safari", "cáp treo" |
| Công viên nước / Thảo cầm viên (`water_park`, `zoo`) | 200.000 – 600.000 | Vé vào cổng |
| Bảo tàng / Di tích (`museum`, `historical_landmark`) | 20.000 – 60.000 | Vé tham quan văn hóa |
| Chợ / Mua sắm (`market`, `shopping_mall`) | 50.000 – 150.000 | Ăn vặt, quà lưu niệm |
| Điểm tự nhiên / Tâm linh / Nghỉ dưỡng | **0 VND** | Bãi biển, công viên, chùa, nhà thờ, check-in khách sạn/resort |
| Fallback mặc định | 60.000 – 150.000 | Các địa điểm chưa phân loại |

---

## 10. Cache 2 Tầng (Generate Trip)
- **Tầng 1 (Pool Cache)**: Key = `destination + sorted interests`. Chứa pool lớn địa điểm.
- **Tầng 2 (Query Cache)**: Key = `destination + raw query`. Fallback khi tầng 1 miss.
- **Eviction**: LRU Cache, giới hạn 200–500 entries, TTL 24h.

---

## 11. Credit / Quota & AI Edit Limits

```typescript
CREDIT_COSTS = {
  GENERATE_TRIP: 1,
  REGENERATE_TRIP: 1,
  EDIT_MESSAGE: 0,         // Dùng freeAIEditLimit riêng, không trừ remainingTrips
  BUILD_TRIP_DRAFT: 0,     // Miễn phí
  ADD_SUGGESTED_PLACES: 0, // Miễn phí
  SUGGESTION_STATUS: 0,    // Miễn phí
}
```

### 11.1. Cơ chế trừ Credit tạo chuyến (`remainingTrips`)
- **Atomic deduction**: `updateMany({ where: { id: userId, remainingTrips: { gte: cost } }, data: { remainingTrips: { decrement: cost } } })` — chống race condition (TOCTOU).
- **Auto-refund**: Cron `cleanupStuckTrips` refund nếu trip stuck → `GENERATION_FAILED`.
- **Double-refund guard**: Dùng `updateMany` với re-check `status=GENERATING` → chỉ 1 cron thắng.

### 11.2. Cơ chế Giới hạn lượt Chỉnh sửa AI (`freeAIEditLimit` & `usedAIEditCount`)
- Mỗi chuyến đi khởi tạo với hạn mức mặc định `freeAIEditLimit: 3` và số lượt đã dùng `usedAIEditCount: 0`.
- **Pre-check trước khi gọi Groq**: Kiểm tra `usedAIEditCount >= freeAIEditLimit`. Nếu đã hết lượt, từ chối ngay lập tức và hướng dẫn quy đổi credit mà không tốn phí token AI.
- **Chỉ tính phí khi thực sự ghi DB**:
  - Nhánh `CLARIFY` (hỏi lại thông tin) hoặc `SUGGESTION` (chỉ liệt kê gợi ý) → **Không trừ lượt**.
  - Nhánh `EDIT` (thực sự thay đổi địa điểm / ngày của chuyến đi) → Tăng `usedAIEditCount` atomic trong transaction với điều kiện `usedAIEditCount: { lt: freeAIEditLimit }`.
- **Hoàn trả lượt khi Hoàn tác (Undo)**: Khi chủ trip bấm nút `Hoàn tác (Undo)`, hệ thống khôi phục `itinerarySnapshot` đồng thời **giảm `usedAIEditCount` đi 1 đơn vị** trong cùng transaction (trả lại đúng lượt vừa hoàn tác).
- **Quy đổi Credit tạo chuyến sang lượt AI Edit (`POST /ai/trips/:tripId/convert-credit-to-edits`)**:
  - Cho phép chủ chuyến đi chuyển đổi: **1 credit `remainingTrips` = +5 lượt chỉnh sửa AI** (`freeAIEditLimit += 5`).
  - Thực hiện atomic transaction: trừ 1 `remainingTrips` của user và tăng 5 `freeAIEditLimit` của trip. Chặn nếu trip đã hoàn thành hoặc hủy.
- **Khóa quyền chỉnh sửa thủ công**: Tất cả thao tác sửa lịch trình thủ công (thêm/sửa/xóa/reorder địa điểm, thêm/xóa ngày) đều tuân thủ chính sách **Owner-only** và hoàn toàn miễn phí.

---

## 12. Schema Changes (v6 & v7)

| Model | Thay đổi (v6) | Thay đổi (v7) |
|-------|--------------|--------------|
| `Trip` | — | +`returnDepartureTime String?`, +`freeAIEditLimit Int (def: 3)`, +`usedAIEditCount Int (def: 0)` |
| `TripDay` | — | +`dayStartTime DateTime?`, +`dismissedMealWarnings String[]` |
| `Message` | +`suggestedPlaces Json?` | +`itinerarySnapshot Json?` (lưu snapshot phục vụ Undo) |
| `TripSuggestion` | `placeCacheId` nullable, +`tripPlaceId Int?`, +`content String?`, bỏ unique constraint | — |
| `TripPlace` | +`suggestions TripSuggestion[]` (relation ngược) | — |
| `Conversation` | +`extractedDestination`, `extractedBudget`, `extractedCategory` | — |

---

## 13. Các tối ưu đáng chú ý

- **Companion Rules**: Prompt phân biệt gia đình có trẻ nhỏ/người già, cặp đôi, nhóm bạn (generate-trip pipeline).
- **Location Bias Động**: Bán kính verify thay đổi theo loại điểm đến (generate-trip pipeline).
- **Prefix Caching trên Groq**: Đưa toàn bộ hướng dẫn tĩnh lên đầu prompt để hưởng giảm 50% chi phí token và giảm tối đa TTFT với model `openai/gpt-oss-120b`.
- **Compression Context**: Chat edit gửi outline text (~200 tokens) thay vì full JSON (~3000 tokens).
- **Deterministic Time Cascade**: Dồn giờ tự động dựa trên `dayStartTime` + duration + 20 phút transit buffer, không phụ thuộc vào LLM tính giờ.
- **Rule-based Cost Estimation**: Chi phí tính tự động theo `types` của Google Places và nhân theo `numberOfPeople`, chống AI bịa giá.
- **allSettled trong Free Chat**: `Promise.allSettled` cho từng search query — 1 query Google fail không block toàn bộ response.
- **`$transaction`**: Các thao tác cập nhật lịch trình, reorder hai pha, bulk insert và undo đều bọc transaction toàn bộ — lỗi giữa chừng rollback sạch sẽ.
- **History window**: Cả free chat và trip-edit đều lấy tối đa 6 message gần nhất (`take: 7`, `skip: 1`).
- **Cache hit limitation**: `build-trip-draft` cache chỉ lưu `destination + budget + category(string)`, không lưu `interests[]`, `numberOfDays`, `numberOfPeople` — FE nên hỏi lại user nếu cần những field này.

---

## 14. Tích Hợp Auth Cho Module AI (Đã Hoàn Thành)

Module AI đã hoàn thành tích hợp Passport JWT Authentication với:
- `@UseGuards(JwtAuthGuard)` trên cả `AiTripsController` và `AiConversationsController`.
- `@CurrentUser() user: AuthenticatedUser` inject trực tiếp thông tin user đã xác thực vào các handler method.
- Đã xóa toàn bộ placeholder `getCurrentUserId()`.

```typescript
// Imports:
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';

// Cấp Controller:
@UseGuards(JwtAuthGuard)
@Controller('ai/trips')
export class AiTripsController { ... }

// Cấp Route Handler:
@Post('generate-trip')
@HttpCode(HttpStatus.ACCEPTED)
async generateTrip(
  @CurrentUser() user: AuthenticatedUser,
  @Body() dto: GenerateTripDto,
) {
  const userId = user.id;
  ...
}
```

Chi tiết bảng tra cứu tất cả các endpoint và cấu hình Frontend xem tại: [`docs/architecture/auth-todo.md`](file:///d:/wego-plaform/wego-platform/docs/architecture/auth-todo.md).
