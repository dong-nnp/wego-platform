# WeGo Platform

Monorepo dùng **npm workspaces**. Một repo, một `package-lock.json` ở root, ba app.

| Workspace | Nội dung | Stack | Port |
| --- | --- | --- | --- |
| [`api/`](api/) | Backend | NestJS 11 + Prisma + PostgreSQL | 3000 |
| [`web/`](web/) | Frontend web | Next.js 16 (App Router) + Tailwind v4 | 3001 |
| [`mobile/`](mobile/) | App di động | Expo SDK 56 + expo-router | 8081 |

## Yêu cầu

- **Node.js >= 20** (repo đang phát triển trên 24 — xem `.nvmrc`)
- **npm 10+** (dùng npm, không dùng yarn/pnpm — chỉ được có một lockfile)
- **PostgreSQL** cho api (tuỳ chọn lúc mới bắt đầu, xem phần Database)
- App **Expo Go phiên bản SDK 56**  

## Cài đặt lần đầu

```bash
git clone <repo-url>
cd wego-platform

# Cài dependency cho CẢ BA workspace bằng một lệnh duy nhất, chạy ở root.
npm install
```

> **Không** chạy `npm install` bên trong `api/`, `web/` hay `mobile/`. Làm vậy sẽ
> sinh lockfile con và phá vỡ workspaces. Luôn cài từ root.


**`api/.env`**

```ini
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/wego?schema=public
DIRECT_URL=postgresql://USER:PASSWORD@localhost:5432/wego?schema=public
CORS_ORIGIN=*
JWT_ACCESS_SECRET=<chuỗi random riêng>
JWT_ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30
PASSWORD_RESET_SECRET=<chuỗi random riêng, tối thiểu 32 ký tự>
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
GOOGLE_PLACES_API_KEY=<google places api key>
GROQ_API_KEY=<groq api key>
SERPER_API_KEY=<serper api key>
GOOGLE_WEB_CLIENT_ID=<google web client id>
GOOGLE_CLIENT_SECRET=<google client secret>
PAYOS_CLIENT_ID=<payOS client id>
PAYOS_API_KEY=<payOS api key>
PAYOS_CHECKSUM_KEY=<payOS checksum key>
```

**`web/.env.local`**

```ini
NEXT_PUBLIC_API_URL=http://localhost:3000
```

**`mobile/.env`**

```ini
# Simulator iOS / Expo web:  http://localhost:3000
# Emulator Android:          http://10.0.2.2:3000
# Điện thoại (Expo Go): http://<IP-LAN-máy-dev>:3000
EXPO_PUBLIC_API_URL=http://localhost:3000
```

Cuối cùng sinh Prisma Client (bắt buộc trước khi chạy api lần đầu):

```bash
npm run db:generate
```

## Chạy

```bash
npm run dev:api      # http://localhost:3000  — Swagger tại /docs
npm run dev:web      # http://localhost:3001
npm run dev:mobile   # Metro tại http://localhost:8081
```

Mỗi lệnh chạy ở một terminal riêng. Web và mobile đều gọi tới api, nên bật api trước.

Trang chủ của web và màn hình đầu của mobile đều hiển thị trạng thái kết nối tới
api — dùng nó để kiểm tra môi trường đã dựng đúng chưa.

## Lệnh dùng chung (chạy ở root)

| Lệnh | Việc |
| --- | --- |
| `npm run lint` | Lint cả ba workspace |
| `npm run lint:fix` | Lint và tự sửa |
| `npm run format` | Prettier format toàn repo |
| `npm run format:check` | Kiểm tra format, không sửa (dùng cho CI) |
| `npm run test` | Chạy unit test của api |
| `npm run build` | Build production api + web |
| `npm run db:generate` | Sinh lại Prisma Client |
| `npm run db:migrate` | Tạo + apply migration |
| `npm run db:studio` | Mở Prisma Studio |

Muốn chạy lệnh cho riêng một workspace, dùng cờ `-w`:

```bash
npm run test -w api
npm install axios -w web        # cài package cho riêng web, vẫn chạy từ root
npx expo install expo-camera -w mobile
```

## Database

api cần `DATABASE_URL` trong `api/.env`. Cách nhanh nhất để có PostgreSQL local:

```bash
docker run --name wego-postgres -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=wego -p 5432:5432 -d postgres:16
```

Chưa có PostgreSQL thì api **vẫn chạy được**: `/health` trả 200, còn
`/health/ready` trả 503 kèm `database: down`. Nhưng biến `DATABASE_URL` vẫn phải
tồn tại trong `.env`, nếu thiếu app sẽ dừng ngay lúc khởi động.

`api/prisma/schema.prisma` hiện chưa có model nào. Người thêm model đầu tiên:

```bash
npm run db:migrate -w api -- --name init
```

## Quy ước code

**Thêm feature mới** — đặt cùng một tên ở cả ba nơi để dễ lần theo:

```
api/src/modules/booking/       # controller, service, dto, module
web/src/features/booking/      # component + hook của trang booking
mobile/src/features/booking/   # component + hook của màn booking
```

- Chỉ đọc biến môi trường ở một chỗ: `api/src/config/configuration.ts`,
  `web/src/lib/env.ts`, `mobile/src/lib/env.ts`.
- Gọi api từ client qua `apiFetch` trong `lib/api-client.ts`, không gọi `fetch` trực tiếp.
- Route nghiệp vụ của api nằm dưới `/api/v1/...`; riêng `/health` không có prefix,
  không có version, để hạ tầng gọi bằng đường dẫn cố định.
- ESLint lo chất lượng code, Prettier lo format. Config Prettier chỉ có **một**
  bản ở root (`.prettierrc`); ESLint có config nền ở `eslint.config.base.mjs`,
  mỗi workspace extend lại.
- File môi trường không bao giờ commit — `.gitignore` chặn cả `.env` lẫn `.env.*`.
  Thêm biến mới thì phải cập nhật mục "Cài đặt lần đầu" ở README này **và** README
  của workspace tương ứng, nếu không đồng đội sẽ không biết mà khai.

## Về `packages/shared`

Hiện **chưa có** package dùng chung. Khi api, web và mobile thực sự cần chia sẻ
type hoặc logic (thường là sau khi có vài feature ổn định), tạo `packages/shared`
rồi thêm `"packages/*"` vào mảng `workspaces` trong `package.json` ở root. Làm
sớm quá chỉ tốn công bảo trì mà chưa dùng đến.

## Tài liệu từng workspace

- [api/README.md](api/README.md) — cấu trúc module, cách thêm feature, lệnh Prisma
- [web/README.md](web/README.md) — cấu trúc thư mục, cách gọi api
- [mobile/README.md](mobile/README.md) — expo-router, `metro.config.js`, chạy trên máy thật
