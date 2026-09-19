# Wego Platform

## Project Overview
Monorepo ứng dụng khám phá & đánh giá địa điểm du lịch Việt Nam.
- `/api` — NestJS, Prisma, PostgreSQL (Neon), Swagger.
- `/web` — Next.js.
- `/mobile` — Expo (React Native).
- `/docs` — Tài liệu kiến trúc & roadmap.

## Setup & Commands
```bash
node >= 20

# Từ root
npm install
npm run dev:api          # API dev server (watch)
npm run dev:web          # Web dev server
npm run lint             # Lint all workspaces
npm run verify           # Format + lint + type-check + test + build

# Từ /api
npm run db:generate      # prisma generate
npm run db:migrate       # prisma migrate dev
npm test                 # Jest
```

## Architecture (đọc trước khi sửa code)
- **Cache & SWR** → `docs/architecture/cache.md` — In-memory Promise Dedup chặn thundering herd, SWR 30 ngày, timeout 10s.
- **Search không dấu** → `docs/architecture/search.md` — Cột `searchText` + `stripDiacritics()` + GIN `pg_trgm`.
- **Auth gaps** → `docs/architecture/auth-todo.md` — AI module đã tích hợp `JwtAuthGuard` + `@CurrentUser()`.
- **Place Report** → `docs/roadmap/place-report-design.md` — Blocked by Auth.
- **AI Trip Planner (v7)** → `docs/architecture/ai-trip-planner.md` — Groq (`openai/gpt-oss-120b`), Cascade Engine, Undo Snapshot, 3 nhánh CLARIFY/SUGGESTION/EDIT, Itinerary CRUD, Cache 2 tầng.
- **Frontend Integration Guide** → `docs/frontend-api-integration.md` — Hướng dẫn kết nối API, ma trận phân quyền Owner/Member, luồng polling, và hợp đồng thông báo/Alert cho Frontend AI.

## AI & Trip Modules — Key Patterns (v7)
Trước khi sửa bất cứ gì trong `api/src/modules/ai/` hoặc `api/src/modules/trips/`:

1. **Controllers tách biệt**: `AiTripsController` (`/ai/trips`), `AiConversationsController` (`/ai/conversations`), và `TripsController` (`/trips`).
2. **sendMessage routing & 3 Nhánh AI Chat**: Phân loại rõ `CLARIFY` (hỏi lại khi câu lệnh mơ hồ, không JSON), `SUGGESTION` (gợi ý/tạo lại cả ngày, hỏi xác nhận), `EDIT` (xuất block JSON cập nhật DB).
3. **Prefix Caching**: System prompt tĩnh đặt ở đầu, dynamic `tripContext` ở cuối. Chat history window `take: 7` (lấy 6 tin nhắn gần nhất = 3 cặp Q&A).
4. **Undo Snapshot an toàn**: Lưu `itinerarySnapshot` vào `Message` trước khi ghi đè lịch trình. Chỉ cho phép hoàn tác tin nhắn edit mới nhất, clear snapshot sau khi undo và **hoàn lại 1 lượt edit**.
5. **Deterministic Time Cascade**: Mọi thao tác thêm/sửa/xóa/reorder place phải gọi `cascadePlacesInDay()` để dồn giờ toán học từ `dayStartTime` (20 phút buffer giữa các điểm).
6. **Two-phase Indexing**: Reorder place trong cùng ngày/khác ngày phải gán `orderIndex` tạm thành số âm (`-(i + 1)`) trước rồi mới gán `0..n-1` (tránh đụng unique constraint).
7. **Rule-based Cost Estimation**: Tính chi phí qua `estimateCostForType()` trong `place-cost.config.ts` nhân theo `numberOfPeople`, không để AI tự bịa giá.
8. **Phân quyền (Owner-only)**: Toàn bộ thao tác sửa đổi lịch trình (place CRUD, day CRUD, chat-edit, confirm-plan, add-suggested-places, undo-edit, convert-credit, xóa trip) là **Owner-only**. Member chỉ được xem và quản lý góp ý cá nhân (`TripSuggestion`).
9. **Credit tạo chuyến & Giới hạn AI Edit**:
   - `remainingTrips`: trừ atomic bằng `updateMany({ where: { id: userId, remainingTrips: { gte: cost } } })`.
   - `freeAIEditLimit` (mặc định 3) & `usedAIEditCount`: pre-check trước khi gọi Groq; chỉ đếm atomic khi nhánh `EDIT` ghi DB; hoàn 1 lượt khi Undo.
   - Quy đổi: 1 credit `remainingTrips` = +5 lượt AI edit (`POST /ai/trips/:tripId/convert-credit-to-edits`).
10. **Xóa Conversation an toàn**: Chặn xóa conversation nếu có `tripId !== null` để bảo vệ snapshot undo của chuyến đi. Chỉ cho phép xóa free-chat.
11. **Xóa Trip & Xóa Day an toàn**:
   - Xóa Trip: Bắt buộc xóa con trước cha: `Message` → `Conversation` → `TripPlace` → `TripDay` → `TripMember/Invite/Suggestion` → `Trip`.
   - Xóa Day: Chặn khi còn 1 ngày. Xóa places của ngày → xóa day → dồn `dayNumber` các ngày sau theo thứ tự tăng dần (`asc`).
12. **suggestedPlaces**: Luôn lưu `placeCacheId` thật từ Google Places (không regex, không AI-generated ID).
13. **$transaction**: Cập nhật lịch trình AI, reorder hai pha, undo snapshot, xóa trip/day và bulk insert phải bọc `$transaction` toàn bộ.
14. **build-trip-draft cache**: Check `conversation.extractedDestination` trước, skip Groq nếu đã có.

## Coding Rules
1. **TypeScript** — Không dùng `any`. Dùng Prisma generated types.
2. **Transaction** — Bọc `$transaction` cho ghi đa bảng hoặc check-then-act.
3. **API Quota** — Mọi lời gọi Google API qua Promise Dedup. Không refresh `CLOSED_PERMANENTLY`.
4. **Error safety** — Background Promise phải `.catch()`. Không để Unhandled Rejection.
5. **Style** — Prettier: single quote, trailing comma, printWidth 100. ESLint: `no-console` warn, `eqeqeq` smart.
6. **Naming** — Files: `kebab-case.ts`. Classes: `PascalCase`. Vars/functions: `camelCase`.
7. **Testing** — Chạy `npm test` từ `/api` sau khi sửa code. Chạy `npm run verify` từ root trước khi commit.
