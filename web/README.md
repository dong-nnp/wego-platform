# web — WeGo Frontend

Next.js 16 (App Router) + TypeScript + Tailwind CSS v4.

## Chạy

Từ **root của monorepo**:

Tự tạo file `web/.env.local` (không có trong repo) với nội dung:

```ini
NEXT_PUBLIC_API_URL=http://localhost:3000
```

Rồi chạy:

```bash
npm run dev:web    # http://localhost:3001
```

Biến `NEXT_PUBLIC_` được nhúng thẳng vào bundle gửi xuống browser — không đặt
secret ở đây.

Web chạy ở port **3001** để không đụng api (3000).

## Cấu trúc

```
src/
├── app/                # route (App Router) — layout.tsx, page.tsx
├── components/ui/      # component tái dùng, không gắn nghiệp vụ
├── features/           # MỖI FEATURE MỘT FOLDER, đặt cùng tên với module bên api
└── lib/
    ├── env.ts          # nơi DUY NHẤT đọc process.env
    └── api-client.ts   # apiFetch — wrapper fetch + parse lỗi của api
```

Import dùng alias `@/` trỏ tới `src/`, ví dụ `import { apiFetch } from '@/lib/api-client'`.

## Gọi API

```ts
import { apiFetch, ApiError } from '@/lib/api-client';

const bookings = await apiFetch<Booking[]>('/api/v1/booking');
```

`apiFetch` ném `ApiError` khi response không ok — `error.status` và `error.body`
lấy đúng hình dạng lỗi mà api trả về.

Trang chủ (`src/app/page.tsx`) đang hiển thị trạng thái kết nối api; nó là ví dụ
tối thiểu, xoá được khi bắt đầu làm giao diện thật.
