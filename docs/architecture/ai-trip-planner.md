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

## 2. API Endpoints (13 endpoints + 1 cron)

| Method | Path | Mô tả | Quyền |
|--------|------|-------|-------|
| POST | `/ai/generate-trip` | Sinh lịch trình (202 async) | owner |
| GET | `/ai/generate-trip/:tripId/status` | Poll trạng thái | owner |
| POST | `/ai/conversations` | Tạo conversation | user |
| POST | `/ai/conversations/:id/messages` | Gửi message (free chat hoặc trip-edit) | owner nếu có tripId |
| GET | `/ai/conversations/:id` | Lịch sử chat | user |
| GET | `/ai/conversations?userId=X` | DS conversations | user |
| POST | `/ai/conversations/:id/build-trip-draft` | Chat → Form bridge | owner |
| PATCH | `/ai/trips/:tripId/confirm-plan` | DRAFT → PLANNING | owner |
| POST | `/ai/trips/:tripId/suggestions` | Tạo góp ý | member/owner |
| GET | `/ai/trips/:tripId/suggestions?status=PENDING` | Xem danh sách góp ý | member/owner |
| DELETE | `/ai/trips/:tripId/suggestions/:id` | Rút lại góp ý (PENDING only) | tác giả suggestion |
| PATCH | `/ai/trips/:tripId/suggestions/:id/status` | Đánh dấu APPLIED/DISMISSED | owner |
| POST | `/ai/trips/:tripId/add-suggested-places` | Thêm place từ chat gợi ý | owner |
| — | Cron `cleanupStuckTrips` | Dọn trip kẹt GENERATING (5 phút) | — |

---

## 3. Flow Tổng Quan — Generate Trip (Smart Retrieval Pipeline)

Thay vì để AI tự bịa địa điểm (hallucinate), hệ thống dùng **Smart Retrieval**:

1. **Smart Query Generation**: Groq sinh 5–7 search queries dựa trên điểm đến + sở thích.
2. **Cached Parallel Search**: Search song song Google Places. Tối ưu bằng LRU Cache 2 tầng.
3. **Dynamic Sample**: Gom nhóm, dedup, sample ngẫu nhiên (`maxTotal = numberOfDays × 10`).
4. **Pin selectedPlaceIds**: Nếu có `selectedPlaceIds` từ form → các place này được đưa vào đầu danh sách và inject Prompt B (bắt buộc xuất hiện trong lịch trình).
5. **AI Planning**: Gửi danh sách nén vào Groq (JSON mode) để sinh lịch trình.
6. **Validate & Verify**: Validate `googlePlaceId`, verify place AI tự đề xuất qua Google Places.
7. **Save**: Lưu vào `Trip → TripDay → TripPlace`.

### Async Pipeline
- Request → tạo `Trip` status `GENERATING` → trả `202 Accepted + tripId`.
- Pipeline chạy ngầm. FE poll `/ai/generate-trip/:tripId/status`.
- Lỗi → `GENERATION_FAILED` + refund credit. Xong → `DRAFT`.
- **Cron cleanup**: Trip stuck `GENERATING` > 3 phút → cron đổi sang `GENERATION_FAILED` + refund 1 credit (atomic `updateMany` chống double-refund).

---

## 4. Trip Status Flow

```
GENERATING → DRAFT → PLANNING → COMPLETED
               ↓         ↓
         GENERATION_FAILED  (cron cleanup nếu stuck > 3 phút)
```

| Status | Owner có thể làm | Member có thể làm |
|--------|-----------------|-------------------|
| `DRAFT` | Chat-edit lịch trình (Prompt E) | — |
| `PLANNING` | Chat-edit + xem/áp dụng góp ý | Tạo/xem/rút `TripSuggestion` |

**`confirm-plan`**: `PATCH /ai/trips/:tripId/confirm-plan` → DRAFT → PLANNING.
- Guard: chỉ owner → 403. Trip không phải DRAFT → 400 (không cho confirm nhiều lần).

---

## 5. Chat Flow (sendMessage)

```
POST /ai/conversations/:id/messages
         ↓
  conversation.tripId?
     ├── null  → Free Chat (Prompt D)
     └── set   → Trip Edit (owner only)
                    ├── DRAFT    → Prompt E
                    └── PLANNING → Prompt E + Prompt C (suggestion context)
```

### Prompt D — Free Chat (2-step)
1. **Step 1** (temp=0.3, JSON mode): Phân tích intent — `needsPlaces: boolean`, `queries: string[]`, `destination: string|null`, `directAnswer: boolean`.
2. **Step 1.5**: Nếu `needsPlaces=true && queries.length > 0` → `Promise.allSettled` search qua `PlacesService.search(q, 4)` cho từng query (tối đa 4 kết quả/query). Dedup by `id`, lấy tối đa **8 places**.
3. **Step 2** (temp=0.7): Groq viết response CHỈ dùng địa điểm thật từ bước 1.5.
4. **Fallback**: Nếu `needsPlaces=false` → dùng `buildDirectAnswerPrompt()` 1 bước (temp=0.7).
5. Lưu `Message.suggestedPlaces` với `placeCacheId` + `googlePlaceId` thật (không regex, không AI-generated ID).
6. **History window**: Lấy **10 message gần nhất** (skip user message vừa thêm để tránh trùng).

### Prompt E — Trip Edit
- Chỉ owner. Guard: `trip.userId !== userId` → 403.
- **Trip context format**: Text outline (Tên place + googlePlaceId), không gửi full JSON — giảm token.
- Khi PLANNING: append Prompt C block (list TripSuggestion PENDING — filter `status: 'PENDING'`).
- **History window**: 10 message gần nhất (skip=1 tránh trùng user message vừa insert).
- Groq call: temp=0.4 (ổn định, ít hallucinate).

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

## 12. Auth TODO

`getCurrentUserId()` hiện là placeholder trả `1`. Cần thay bằng `@CurrentUser()` decorator từ JWT guard khi auth sẵn sàng. Xem `docs/architecture/auth-todo.md`.
