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
- **AI Trip Planner (v6)** → `docs/architecture/ai-trip-planner.md` — Groq + Google Places, Smart Retrieval, Cache 2 tầng, Async Pipeline, Free Chat 2-step, TripSuggestion CRUD, DRAFT/PLANNING flow.

## AI Module — Key Patterns (v6)
Trước khi sửa bất cứ gì trong `api/src/modules/ai/`:

1. **2 Controllers tách biệt**: `AiTripsController` (`/ai/trips`) và `AiConversationsController` (`/ai/conversations`).
2. **sendMessage routing**: Nếu `conversation.tripId != null` → trip-edit (owner only). Nếu null → free chat (Prompt D 2-step).
3. **Phân quyền**: Owner-only cho chat-edit, confirm-plan, add-suggested-places. Member + owner cho suggestion CRUD.
4. **Credit atomic**: Dùng `updateMany({ where: { remainingTrips: { gte: cost } } })` — không dùng findUnique + update riêng.
5. **suggestedPlaces**: Luôn lưu `placeCacheId` thật từ Google Places (không regex, không AI-generated ID).
6. **$transaction**: `add-suggested-places` bọc transaction toàn bộ bulk insert.
7. **build-trip-draft cache**: Check `conversation.extractedDestination` trước, skip Groq nếu đã có.

## Coding Rules
1. **TypeScript** — Không dùng `any`. Dùng Prisma generated types.
2. **Transaction** — Bọc `$transaction` cho ghi đa bảng hoặc check-then-act.
3. **API Quota** — Mọi lời gọi Google API qua Promise Dedup. Không refresh `CLOSED_PERMANENTLY`.
4. **Error safety** — Background Promise phải `.catch()`. Không để Unhandled Rejection.
5. **Style** — Prettier: single quote, trailing comma, printWidth 100. ESLint: `no-console` warn, `eqeqeq` smart.
6. **Naming** — Files: `kebab-case.ts`. Classes: `PascalCase`. Vars/functions: `camelCase`.
7. **Testing** — Chạy `npm test` từ `/api` sau khi sửa code. Chạy `npm run verify` từ root trước khi commit.
