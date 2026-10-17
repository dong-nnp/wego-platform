# api — WeGo Backend

NestJS 11 + TypeScript + Prisma (PostgreSQL).

## Chạy

Mọi lệnh chạy từ **root của monorepo**:

Tự tạo file `api/.env` (không có trong repo) với nội dung:

```ini
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/wego?schema=public
DIRECT_URL=postgresql://USER:PASSWORD@localhost:5432/wego?schema=public
CORS_ORIGIN=*
JWT_ACCESS_SECRET=<chuỗi random dài, ví dụ: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))">
JWT_ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30
PASSWORD_RESET_SECRET=<chuỗi random riêng, tối thiểu 32 ký tự>
PASSWORD_RESET_OTP_TTL_SECONDS=600
PASSWORD_RESET_TOKEN_TTL_SECONDS=600
PASSWORD_RESET_MAX_ATTEMPTS=5
PASSWORD_RESET_RESEND_COOLDOWN_SECONDS=60
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<smtp username>
SMTP_PASSWORD=<smtp password>
SMTP_FROM=no-reply@example.com
CLOUDINARY_CLOUD_NAME=<cloudinary cloud name>
CLOUDINARY_API_KEY=<cloudinary api key>
CLOUDINARY_API_SECRET=<cloudinary api secret>
CLOUDINARY_UPLOAD_FOLDER=wego
GOOGLE_WEB_CLIENT_ID=<google web client id>
GOOGLE_CLIENT_SECRET=<google client secret>
GOOGLE_ANDROID_CLIENT_ID=<google android client id>
GOOGLE_OAUTH_CALLBACK_URL=http://localhost:3000/api/v1/auth/google/callback
GOOGLE_OAUTH_LINK_CALLBACK_URL=http://localhost:3000/api/v1/auth/google/link-account/callback
PAYOS_CLIENT_ID=<payOS client id>
PAYOS_API_KEY=<payOS api key>
PAYOS_CHECKSUM_KEY=<payOS checksum key>
PAYOS_RETURN_URL=http://localhost:3001/payment/success
PAYOS_CANCEL_URL=http://localhost:3001/payment/cancel
PAYOS_BASE_URL=https://api-merchant.payos.vn
PAYOS_PAYMENT_TTL_MINUTES=15
PAYOS_TIMEOUT_MS=10000
CLOSURE_REPORT_MIN_ACCOUNT_AGE_DAYS=30
```

Rồi chạy:

```bash
npm run db:generate            # sinh Prisma Client
npm run dev:api                # http://localhost:3000
```

Biến kết nối, JWT, Google OAuth và SMTP không có giá trị mặc định an toàn nên
phải được cấu hình trước khi app khởi động. Các TTL/chính sách có giá trị mặc định — khai báo đầy đủ ở
[src/config/env.validation.ts](src/config/env.validation.ts).

`JWT_ACCESS_SECRET` và `PASSWORD_RESET_SECRET` phải là hai chuỗi random riêng cho từng môi trường, không
commit vào repo, không dùng chung giữa dev/staging/production.

| Đường dẫn           | Ý nghĩa                                             |
| ------------------- | --------------------------------------------------- |
| `GET /health`       | Liveness — luôn 200 nếu app còn sống, không đụng DB |
| `GET /health/ready` | Readiness — 200 nếu DB sống, 503 nếu DB chết        |
| `/docs`             | Swagger UI (chỉ bật khi `NODE_ENV !== production`)  |
| `/api/v1/...`       | Mọi route nghiệp vụ                                 |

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

## Change password API

`POST /api/v1/auth/change-password` requires `Authorization: Bearer <accessToken>`.
The account is taken from the authenticated session; do not send a user ID or email.

```json
{
  "currentPassword": "P@ssw0rd123",
  "newPassword": "N3wP@ssword"
}
```

The new password must differ from the current password and contain at least 8 characters,
including uppercase, lowercase, a number and a symbol. Both fields are limited to 255 characters.
Success returns HTTP 200 with `{ "message": "Mật khẩu đã được cập nhật." }`.
All existing access tokens, refresh tokens and pending password-reset requests are invalidated;
the user must log in again. The password update and revocations run in one database transaction.

Invalid input, reuse of the current password and Google-only accounts without a local password
return 400. An invalid session or incorrect current password returns 401. Accounts that become
inactive during the request are rejected. Swagger documents the endpoint under `auth`.

If the user forgot their current password, use the existing public flow:
`POST /api/v1/auth/forgot-password` → `POST /api/v1/auth/verify-otp` →
`POST /api/v1/auth/reset-password`.

## payOS payment API

New accounts start with one free trip. Paid packages are seeded by database migration:

| Package       |       Price | Trip credits |
| ------------- | ----------: | -----------: |
| Starter Pack  |  39,000 VND |            3 |
| Explorer Pack |  99,000 VND |           10 |
| Group Pack    | 169,000 VND |           20 |

| Method | Path                              | Auth            | Purpose                                         |
| ------ | --------------------------------- | --------------- | ----------------------------------------------- |
| `GET`  | `/api/v1/payments/packages`       | No              | List active trip packages                       |
| `POST` | `/api/v1/payments/payos/checkout` | Bearer          | Create a checkout from `{ "tripPackageId": 1 }` |
| `POST` | `/api/v1/payments/payos/webhook`  | payOS signature | Receive payment confirmation; retry-safe        |
| `GET`  | `/api/v1/payments/:id`            | Bearer          | Read an owned payment                           |
| `POST` | `/api/v1/payments/:id/sync`       | Bearer          | Reconcile an owned payment with payOS           |

Configure the public webhook URL as
`https://<api-host>/api/v1/payments/payos/webhook`. The amount is always loaded from the database;
the client cannot override it. See [PAYOS_TEST_PLAN.md](PAYOS_TEST_PLAN.md) for acceptance checks.

## Database

```bash
npm run db:migrate -w api -- --name ten_migration   # tạo migration + apply
npm run db:generate                                 # sinh lại Prisma Client
npm run db:studio                                   # GUI xem dữ liệu
```

## Các Module Nghiệp Vụ & API Chính

Tất cả các route nghiệp vụ có tiền tố: `/api/v1`

| Module      | Prefix     | Chức năng chính                                                                                                                                                                                    |
| ----------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Auth**    | `/auth`    | Đăng ký, đăng nhập Local & Google OAuth, refresh token, thu hồi phiên, đặt lại mật khẩu qua email OTP.                                                                                             |
| **Users**   | `/users`   | Xem/sửa thông tin cá nhân (`/users/me`), upload avatar, lấy danh sách địa điểm yêu thích (`/users/me/favorites`).                                                                                  |
| **Places**  | `/places`  | Tìm kiếm địa điểm, xem chi tiết + Google Cache, upload/xóa ảnh, báo sai, lưu/bỏ lưu yêu thích (`/places/:id/favorite`).                                                                            |
| **Reviews** | `/reviews` | CRUD bài đánh giá địa điểm, xem đánh giá của tôi và của từng địa điểm.                                                                                                                             |
| **Trips**   | `/trips`   | Quản lý vòng đời chuyến đi (`GET /trips`, `PATCH /trips/:id`, `DELETE /trips/:id`), thêm/xóa ngày (`/trips/:id/days`), tạo link mời & QR code, duyệt tham gia, quản lý thành viên.                 |
| **AI**      | `/ai`      | Sinh lịch trình tự động (`/ai/trips/generate-trip`), chat AI (free-chat & trip-edit), snapshot undo, giới hạn lượt sửa AI, quy đổi credit sang lượt sửa (`/ai/trips/:id/convert-credit-to-edits`). |
| **Upload**  | `/upload`  | Tải lên hình ảnh an toàn với magic bytes validation, rate-limiting và Cloudinary storage.                                                                                                          |
| **Health**  | `/health`  | Kiểm tra trạng thái hoạt động của server và kết nối cơ sở dữ liệu.                                                                                                                                 |

Tài liệu chi tiết về kiến trúc AI và quy tắc nghiệp vụ xem tại: [`docs/architecture/ai-trip-planner.md`](../docs/architecture/ai-trip-planner.md).
