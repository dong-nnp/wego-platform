# Wego Platform

## Project Overview
Monorepo ứng dụng khám phá & đánh giá địa điểm du lịch Việt Nam.
- `/api` — NestJS, Prisma, PostgreSQL (Neon), Swagger.
- `/web` — Next.js.
- `/mobile` — Expo (React Native).
- `/docs` — Tài liệu kiến trúc & roadmap.

## Common Commands
```bash
# Từ root (monorepo)
npm run dev:api          # Chạy API dev server (watch mode)
npm run dev:web          # Chạy Web dev server
npm run lint             # Lint tất cả workspaces
npm run verify           # Format check + lint + type-check + test + build

# Từ /api
npm run db:generate      # prisma generate (sau khi sửa schema)
npm run db:migrate       # prisma migrate dev
npm test                 # Jest (passWithNoTests)
```

## Architecture References
Đọc file tương ứng **trước khi sửa code liên quan**:

| Chủ đề | File | Tóm 1 dòng |
|---|---|---|
| Cache & SWR | `docs/architecture/cache.md` | In-memory Promise Dedup, SWR 30 ngày, timeout 10s |
| Search không dấu | `docs/architecture/search.md` | Cột `searchText` + `stripDiacritics()` + GIN `pg_trgm` |
| Auth gaps | `docs/architecture/auth-todo.md` | `getCurrentUserId()` là placeholder trả `1` — chưa JWT |
| Place Report | `docs/roadmap/place-report-design.md` | Blocked by Auth — thiết kế closure report từ cộng đồng |
| AI Trip Planner (v7) | `docs/architecture/ai-trip-planner.md` | Groq (`openai/gpt-oss-120b`), Cascade Engine, Undo Snapshot, 3 nhánh CLARIFY/SUGGESTION/EDIT, Itinerary CRUD |

## AI Module — Key Patterns (v7)
Trước khi sửa `api/src/modules/ai/`:

| Pattern | Quy tắc |
|---------|---------|
| Controllers | 2 controller tách biệt: `AiTripsController` (`/ai/trips`), `AiConversationsController` (`/ai/conversations`) |
| sendMessage | `tripId != null` → trip-edit (owner-only guard). `tripId == null` → free chat Prompt D 2-step |
| 3 Nhánh AI Chat | Phân loại chặt `CLARIFY` (hỏi lại khi mơ hồ, không JSON), `SUGGESTION` (gợi ý/tạo lại cả ngày, hỏi xác nhận), `EDIT` (xuất JSON) |
| Prefix Caching | System prompt tĩnh đặt ở đầu, dynamic `tripContext` ở cuối. Chat history window `take: 7` (lấy 6 tin nhắn gần nhất) |
| Undo Snapshot | Lưu `itinerarySnapshot` vào `Message` trước khi AI sửa DB. Chỉ cho phép undo tin nhắn edit mới nhất |
| Cascade Engine | Mọi thao tác thêm/sửa/xóa/reorder place phải gọi `cascadePlacesInDay()` để dồn giờ từ `dayStartTime` |
| Two-phase Indexing | Reorder place phải gán `orderIndex` tạm thành số âm trước rồi mới gán `0..n-1` (tránh đụng unique constraint) |
| DRAFT/PLANNING | `DRAFT`: owner chat riêng, không đọc suggestion. `PLANNING`: inject suggestion context (Prompt C) |
| Credit deduction | Dùng `updateMany({ remainingTrips: { gte: cost } })` — tuyệt đối không `findUnique + update` (TOCTOU) |
| suggestedPlaces | Luôn lưu `placeCacheId` thật từ Google (qua `PlacesService.search()`), không regex |
| Cost Estimation | Dùng bảng giá quy chuẩn `place-cost.config.ts` nhân theo `numberOfPeople`, không để AI tự bịa giá |
| build-trip-draft | Check `conversation.extractedDestination` cache trước — skip Groq nếu đã có |
| $transaction | Bulk insert, reorder hai pha, cập nhật lịch trình và undo snapshot phải bọc `$transaction` toàn bộ |
| Double-refund | Cron cleanup dùng `updateMany` re-check `status=GENERATING` — chỉ 1 worker thắng |

## General Rules
1. **No `any`** — dùng Prisma generated types (`Prisma.PlaceCacheGetPayload`, `Prisma.PlaceCacheInclude`...).
2. **Transaction** — bọc `$transaction` cho mọi thao tác ghi đa bảng hoặc check-then-act (chống race condition).
3. **API Quota** — mọi lời gọi Google API phải qua lớp Promise Dedup. Không refresh place `CLOSED_PERMANENTLY`.
4. **Error safety** — background Promise phải gắn `.catch()` tường minh, tránh crash Node do Unhandled Rejection.
5. **Style** — Prettier (single quote, trailing comma, 100 chars). ESLint (`no-console` warn, `eqeqeq` smart, no unused vars).
6. **Naming** — Files: `kebab-case.ts`. Classes: `PascalCase`. Variables/functions: `camelCase`.
