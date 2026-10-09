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

## Giao diện và chế độ tối của điện thoại

Chọn **Cá nhân → Cài đặt → Giao diện → Chế độ tối**. App mặc định sáng, lưu lựa chọn
riêng trong AsyncStorage, đồng bộ navigation, status bar, native Appearance và màu
các màn hình. Thay đổi chế độ sáng/tối của điện thoại không thay đổi lựa chọn này.
`userInterfaceStyle: automatic` cho phép native hỗ trợ cả hai theme; theme thực tế
do app điều khiển. Cần build APK mới để nhận thay đổi cấu hình native.

Các màn dùng `useAppStyles`/`useThemeColor` từ `src/lib/theme-provider.tsx`; bố cục
gọn dùng `useResponsiveStyles` khi chiều rộng dưới 380 hoặc font hệ thống lớn.

Ảnh đại diện lấy từ `GET /api/v1/users/me` khi khôi phục phiên và trở lại app.
Trong **Chỉnh sửa hồ sơ**, chọn ảnh (tối đa 5 MB), upload với purpose `AVATAR`, rồi
bấm **Lưu** để cập nhật `PATCH /api/v1/users/me` và đồng bộ các avatar trong app.

Địa điểm AI chưa có ID mở trang detail và tra cứu bằng tên/điểm đến. Chỉ kết quả
trùng tên duy nhất được mở tự động; nhiều kết quả cần chọn đúng địa điểm. Khoảng
thời gian tự do/nghỉ tại chỗ không được gán mã địa điểm giả.

Kiểm tra mobile: `npm run type-check -w mobile`, `npm run lint -w mobile`,
`npm run test:regressions -w mobile`, `npm run bundle -w mobile`.

## Thanh toán trên mobile

Luồng thanh toán mobile: chọn gói → `/payment-checkout?paymentId=...` mở PayOS
trong WebView → `/payment-result` xác minh qua API → cập nhật lượt tạo chuyến
→ tự chuyển sau 5 giây đến `/trip?view=create`. Người dùng cũng có thể bấm
“Tạo chuyến đi AI ngay”. Trạng thái chờ được kiểm tra mỗi 5 giây khi màn hình
đang mở, và khi quay lại app từ ứng dụng ngân hàng. Callback chỉ kích hoạt
kiểm tra API; `status=PAID` trên URL không được dùng để tự cộng lượt.

`returnUrl`/`cancelUrl` hiện do API cấu hình bằng `PAYOS_RETURN_URL` và
`PAYOS_CANCEL_URL`, mobile không truyền đè hai trường này. WebView bắt callback
PayOS của đúng mã đơn trước khi tải URL, kể cả URL localhost. Nếu chủ động mở
trình duyệt bên ngoài, cần quay lại app để nhận kết quả; trang trả về của trình
duyệt vẫn phụ thuộc cấu hình API. Không có thay đổi cấu hình backend trong bản sửa này.

Tài liệu callback: [payOS Return URL](https://payos.vn/docs/du-lieu-tra-ve/return-url/).

## Google login trên APK Android

Nút Google tại màn hình đăng nhập lấy ID token bằng native Google Sign-In, gửi
`POST /api/v1/auth/google` với `platform: ANDROID`, rồi lấy `GET /api/v1/users/me`
để lưu đầy đủ hồ sơ cùng access/refresh token. Backend đã hỗ trợ luồng này.

Trước khi build APK có Google login:

1. Lấy **Web OAuth Client ID** cùng Google Cloud project với backend
   (`GOOGLE_WEB_CLIENT_ID` trên Render). Đặt `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
   trong `mobile/.env` để chạy local, và tạo biến cùng tên trong EAS environment
   **preview**, visibility **Plain text**, để dùng cho build cloud. Client ID là
   thông tin công khai; không đưa Google Client Secret vào mobile.
2. Trong Google Cloud Console, tạo OAuth client loại **Android**, package
   `com.wego.app`, với **SHA-1 của keystore EAS** đang ký APK. Xem fingerprint bằng
   `npx eas-cli@latest credentials --platform android` từ thư mục `mobile`.
   Nếu OAuth consent screen ở chế độ Testing, thêm email dùng thử vào Test users.
3. Build lại bằng `npx eas-cli@latest build --platform android --profile preview`.
   Cài APK và thử chọn tài khoản Google. Thiếu cấu hình Client ID hoặc SHA-1 sẽ
   không đăng nhập được; đăng nhập email/mật khẩu vẫn dùng như trước.

SDK native Android được React Native autolinking tự liên kết, không cần Firebase.
Google login hiện chỉ hỗ trợ Android; Expo Go và các nền tảng khác hiển thị thông
báo khi bấm Google. iOS cần OAuth client và URL scheme riêng trước khi tích hợp.

Icon APK dùng `assets/images/app-icon.png` và `app-icon-foreground.png`, được
chuyển từ frame 48×48 lớn nhất của `favicon.ico`; foreground có khoảng trống để
không bị cắt bởi adaptive icon. Đổi icon hoặc thêm SDK native cần build APK mới.

Tài liệu: [Google Sign-In configuration](https://react-native-google-signin.github.io/docs/setting-up/get-config-file)
và [Expo build process](https://docs.expo.dev/build-reference/android-builds/).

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
