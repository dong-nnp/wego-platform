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
- **Auth gaps** → `docs/architecture/auth-todo.md` — userId đang lấy từ body/query (chưa JWT), admin routes chưa guard.
- **Place Report** → `docs/roadmap/place-report-design.md` — Blocked by Auth.

## Coding Rules
1. **TypeScript** — Không dùng `any`. Dùng Prisma generated types.
2. **Transaction** — Bọc `$transaction` cho ghi đa bảng hoặc check-then-act.
3. **API Quota** — Mọi lời gọi Google API qua Promise Dedup. Không refresh `CLOSED_PERMANENTLY`.
4. **Error safety** — Background Promise phải `.catch()`. Không để Unhandled Rejection.
5. **Style** — Prettier: single quote, trailing comma, printWidth 100. ESLint: `no-console` warn, `eqeqeq` smart.
6. **Naming** — Files: `kebab-case.ts`. Classes: `PascalCase`. Vars/functions: `camelCase`.
7. **Testing** — Chạy `npm test` từ `/api` sau khi sửa code. Chạy `npm run verify` từ root trước khi commit.
