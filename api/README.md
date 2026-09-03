# api — WeGo Backend

NestJS 11 + TypeScript + Prisma (PostgreSQL).

## Chạy

Mọi lệnh chạy từ **root của monorepo**:

Tự tạo file `api/.env` (không có trong repo) với nội dung:

```ini
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/wego?schema=public
CORS_ORIGIN=*
JWT_ACCESS_SECRET=<chuỗi random dài, ví dụ: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))">
JWT_ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30
```

Rồi chạy:

```bash
npm run db:generate            # sinh Prisma Client
npm run dev:api                # http://localhost:3000
```

Biến bắt buộc: `DATABASE_URL`, `JWT_ACCESS_SECRET`. Các biến còn lại có giá
trị mặc định — khai báo đầy đủ ở
[src/config/env.validation.ts](src/config/env.validation.ts).

`JWT_ACCESS_SECRET` phải là chuỗi random riêng cho từng môi trường, không
commit vào repo, không dùng chung giữa dev/staging/production.

| Đường dẫn | Ý nghĩa |
| --- | --- |
| `GET /health` | Liveness — luôn 200 nếu app còn sống, không đụng DB |
| `GET /health/ready` | Readiness — 200 nếu DB sống, 503 nếu DB chết |
| `/docs` | Swagger UI (chỉ bật khi `NODE_ENV !== production`) |
| `/api/v1/...` | Mọi route nghiệp vụ |

App vẫn boot được khi chưa có PostgreSQL — lúc đó `/health` trả 200 còn
`/health/ready` trả 503. Nhưng `DATABASE_URL` vẫn **bắt buộc** phải có trong
`.env`, thiếu là app dừng ngay lúc khởi động.

## Cấu trúc

```
src/
├── main.ts                 # bootstrap: prefix, versioning, CORS, validation, Swagger
├── app.module.ts           # đăng ký feature module tại đây
├── config/
│   ├── configuration.ts    # nơi DUY NHẤT đọc process.env
│   └── env.validation.ts   # khai báo + validate biến môi trường
├── common/                 # code dùng chung, không thuộc feature nào
│   ├── filters/            # AllExceptionsFilter — chuẩn hoá JSON lỗi
│   ├── interceptors/       # LoggingInterceptor
│   ├── decorators/ guards/ pipes/
├── prisma/                 # PrismaService (@Global, inject thẳng vào service)
└── modules/                # MỖI FEATURE MỘT FOLDER
    └── health/             # khuôn mẫu tối thiểu để copy
```

## Thêm một feature mới

```bash
npx nest g module modules/booking
npx nest g controller modules/booking --flat
npx nest g service modules/booking --flat
```

Rồi thêm `BookingModule` vào `imports` của `app.module.ts`. Trong service, inject
`PrismaService` qua constructor — không cần import `PrismaModule`.

DTO đặt trong `modules/<feature>/dto/`, dùng `class-validator`; `ValidationPipe`
global sẽ tự loại bỏ field lạ và ép kiểu.

## Database

```bash
npm run db:migrate -w api -- --name ten_migration   # tạo migration + apply
npm run db:generate                                 # sinh lại Prisma Client
npm run db:studio                                   # GUI xem dữ liệu
```

`prisma/schema.prisma` hiện chưa có model nào — người thêm model đầu tiên chạy
`npm run db:migrate -w api -- --name init`.
