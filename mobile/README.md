# mobile — WeGo App

React Native qua Expo SDK 56 + TypeScript + expo-router (file-based routing).

> **SDK 56 không phải bản mới nhất** (hiện tại là 57) — đây là lựa chọn có chủ ý
> để hệ sinh thái thư viện ổn định hơn. Hệ quả: cách chạy trên điện thoại thật
> khác so với mặc định, xem mục [Chạy trên điện thoại thật](#chạy-trên-điện-thoại-thật).

## Chạy

Từ **root của monorepo**:

Tự tạo file `mobile/.env` (không có trong repo) với nội dung:

```ini
# Simulator iOS / Expo web:  http://localhost:3000
# Emulator Android:          http://10.0.2.2:3000
# Điện thoại thật (Expo Go): http://<IP-LAN-máy-dev>:3000
EXPO_PUBLIC_API_URL=http://localhost:3000
```

Rồi chạy:

```bash
npm run dev:mobile      # Metro bundler ở http://localhost:8081
```


## Cấu trúc

```
src/
├── app/                # route — mỗi file là một màn hình (expo-router)
│   ├── _layout.tsx     # layout gốc, khai báo Stack
│   └── index.tsx       # màn hình `/`
├── components/         # component tái dùng, không gắn nghiệp vụ
├── features/           # MỖI FEATURE MỘT FOLDER, đặt cùng tên với module bên api
└── lib/
    ├── env.ts          # nơi DUY NHẤT đọc process.env
    └── api-client.ts   # apiFetch — wrapper fetch + parse lỗi của api
```

Import dùng alias `@/` trỏ tới `src/`, ví dụ `import { apiFetch } from '@/lib/api-client'`.

## metro.config.js — đừng xoá

Trong npm workspaces, phần lớn package bị hoist lên `../node_modules`, còn Metro
mặc định chỉ tìm trong `mobile/node_modules`. `metro.config.js` khai báo cả hai
đường dẫn; thiếu nó thì bundle lỗi `Unable to resolve module`.

Sau khi cài thêm package, nếu Metro vẫn báo không tìm thấy, xoá cache:

```bash
npx expo start --clear
```

## Cài thêm package

Dùng `expo install` để lấy đúng version tương thích SDK, thay vì `npm install`:

```bash
npx expo install <package> -- -w mobile
```
