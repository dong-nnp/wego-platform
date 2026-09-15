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
- **Auth gaps** → `docs/architecture/auth-todo.md` — `getCurrentUserId()` là placeholder trả `1`, chưa JWT. Cần thay bằng `@CurrentUser()` decorator.
- **Place Report** → `docs/roadmap/place-report-design.md` — Blocked by Auth.
- **AI Trip Planner (v7)** → `docs/architecture/ai-trip-planner.md` — Groq (`openai/gpt-oss-120b`), Cascade Engine, Undo Snapshot, 3 nhánh CLARIFY/SUGGESTION/EDIT, Itinerary CRUD, Cache 2 tầng.

## AI Module — Key Patterns (v7)
Trước khi sửa bất cứ gì trong `api/src/modules/ai/`:

1. **2 Controllers tách biệt**: `AiTripsController` (`/ai/trips`) và `AiConversationsController` (`/ai/conversations`).
2. **sendMessage routing & 3 Nhánh AI Chat**: Phân loại rõ `CLARIFY` (hỏi lại khi câu lệnh mơ hồ, không JSON), `SUGGESTION` (gợi ý/tạo lại cả ngày, hỏi xác nhận), `EDIT` (xuất block JSON cập nhật DB).
3. **Prefix Caching**: System prompt tĩnh đặt ở đầu, dynamic `tripContext` ở cuối. Chat history window `take: 7` (lấy 6 tin nhắn gần nhất = 3 cặp Q&A).
4. **Undo Snapshot an toàn**: Lưu `itinerarySnapshot` vào `Message` trước khi ghi đè lịch trình. Chỉ cho phép hoàn tác tin nhắn edit mới nhất, clear snapshot sau khi undo.
5. **Deterministic Time Cascade**: Mọi thao tác thêm/sửa/xóa/reorder place phải gọi `cascadePlacesInDay()` để dồn giờ toán học từ `dayStartTime` (20 phút buffer giữa các điểm).
6. **Two-phase Indexing**: Reorder place trong cùng ngày/khác ngày phải gán `orderIndex` tạm thành số âm (`-(i + 1)`) trước rồi mới gán `0..n-1` (tránh đụng unique constraint).
7. **Rule-based Cost Estimation**: Tính chi phí qua `estimateCostForType()` trong `place-cost.config.ts` nhân theo `numberOfPeople`, không để AI tự bịa giá.
8. **Phân quyền**: Owner-only cho chat-edit, confirm-plan, add-suggested-places, undo-edit. Member + owner cho suggestion CRUD và place CRUD.
9. **Credit atomic**: Dùng `updateMany({ where: { remainingTrips: { gte: cost } } })` — không dùng findUnique + update riêng.
10. **suggestedPlaces**: Luôn lưu `placeCacheId` thật từ Google Places (không regex, không AI-generated ID).
11. **$transaction**: Cập nhật lịch trình AI, reorder hai pha, undo snapshot và bulk insert phải bọc `$transaction` toàn bộ.
12. **build-trip-draft cache**: Check `conversation.extractedDestination` trước, skip Groq nếu đã có.

## Coding Rules
1. **TypeScript** — Không dùng `any`. Dùng Prisma generated types.
2. **Transaction** — Bọc `$transaction` cho ghi đa bảng hoặc check-then-act.
3. **API Quota** — Mọi lời gọi Google API qua Promise Dedup. Không refresh `CLOSED_PERMANENTLY`.
4. **Error safety** — Background Promise phải `.catch()`. Không để Unhandled Rejection.
5. **Style** — Prettier: single quote, trailing comma, printWidth 100. ESLint: `no-console` warn, `eqeqeq` smart.
6. **Naming** — Files: `kebab-case.ts`. Classes: `PascalCase`. Vars/functions: `camelCase`.
7. **Testing** — Chạy `npm test` từ `/api` sau khi sửa code. Chạy `npm run verify` từ root trước khi commit.
