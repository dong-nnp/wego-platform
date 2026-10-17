# mobile — WeGo App

React Native qua Expo SDK 57 + TypeScript + expo-router (file-based routing).

Dùng Node.js từ 22.13 trở lên; các profile EAS dùng Node 22.23.3.
Expo 57.0.30 và React Native 0.86.3 đã bao gồm các bản vá Hermes của SDK 57.

## Cài dependencies riêng cho mobile

Từ root, dùng lockfile riêng trong `mobile` để không cập nhật root lockfile:

```bash
npm ci --prefix mobile --workspaces=false
```

Root lockfile vẫn thuộc trạng thái dependency cũ của monorepo. Không dùng
`npm ci` ở root để cài bản mobile này khi root lockfile chưa được cập nhật.
Các profile EAS đặt `EAS_NO_FROZEN_LOCKFILE=1` theo cơ chế
[Expo hỗ trợ](https://docs.expo.dev/build-reference/caching/), để EAS giải lại
workspace dependencies thay vì chạy `npm ci` với root lockfile cũ. EAS mặc định
cài từ root nên không dùng lockfile riêng của mobile; các dependency gián tiếp
trong cloud build có thể thay đổi. Root lockfile không được sửa trong bản nâng cấp này.

Đã thêm `expo-dev-client` cho profile development. Sau khi nâng SDK, cần tạo
lại development build/APK; bản native SDK 56 không chạy bundle SDK 57.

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

App chỉ dùng giao diện sáng. Đã bỏ công tắc chế độ tối và bảng màu tối; lựa chọn
theme cũ được xoá, không chặn khởi động. Navigation, status bar và Appearance dùng
giao diện sáng, `userInterfaceStyle: light`. Plugin `with-light-theme` tắt Android
Force Dark cho AppTheme. Cần build APK mới để nhận cấu hình native này.

Các màn dùng `useAppStyles`/`useThemeColor` từ `src/lib/theme-provider.tsx`; bố cục
gọn dùng `useResponsiveStyles` khi chiều rộng dưới 380 hoặc font hệ thống lớn.

Ảnh đại diện lấy từ `GET /api/v1/users/me` khi khôi phục phiên và trở lại app.
Trong **Chỉnh sửa hồ sơ**, chọn ảnh (tối đa 5 MB), upload với purpose `AVATAR`, rồi
bấm **Lưu** để cập nhật `PATCH /api/v1/users/me` và đồng bộ các avatar trong app.
Upload native dùng `File` từ `expo-file-system` trong FormData, tương thích bộ
serializer của Expo SDK 57. Không gửi object `{ uri, name, type }` cũ vào fetch.

BE hiện có `forgot-password` → `verify-otp` → `reset-password`; chưa có endpoint
`change-password` nhận mật khẩu hiện tại. Mobile không coi HTTP 404 là đổi mật
khẩu thành công và có nút chuyển sang luồng đặt lại mật khẩu qua email (OTP).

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

Hai OAuth client có vai trò riêng:

- **Android Client ID**: `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` trong `mobile/.env`,
  khớp `GOOGLE_ANDROID_CLIENT_ID` của BE. Google Play Services chọn credential
  Android từ **package + SHA-1** của APK đang cài; SDK không có tham số
  `androidClientId` trong `GoogleSignin.configure()`.
- **Web/server Client ID**: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, khớp
  `GOOGLE_WEB_CLIENT_ID` của BE. SDK cần trường `webClientId` này để lấy ID token
  gửi `POST /api/v1/auth/google` với `platform: ANDROID`. Không thay Android ID
  vào trường này: Google sẽ báo `DEVELOPER_ERROR`/code 10. BE hiện chấp nhận
  audience của cả hai client.

Trước khi build APK có Google login:

1. Điền cả hai Client ID từ cùng Google Cloud project vào `mobile/.env`.
   `eas.json` đã khai báo cả hai cho development, preview và production.
   Client ID là thông tin công khai; không chép Google Client Secret sang mobile.
2. Trong Google Cloud Console, kiểm tra OAuth client **Android** tương ứng với
   ID đã điền: package phải là **`com.wegoplatform.app`** (theo `app.json`),
   SHA-1 phải khớp keystore ký APK. Xem fingerprint bằng
   `npx eas-cli@latest credentials --platform android` từ thư mục `mobile`.
   Development build, APK EAS và bản Google Play có thể dùng SHA-1 khác nhau;
   cần đăng ký credential Android phù hợp cho từng chữ ký. Đặt Android Client ID
   tương ứng trong env của build profile đó.
3. Nếu OAuth consent screen ở chế độ Testing, thêm email vào Test users.
   Restart local bằng `npx expo start -c` sau khi đổi `.env`; với APK cần build
   lại bằng `npx eas-cli@latest build --platform android --profile preview`.
   Việc đổi env không tự cập nhật package/SHA-1 trên Google Cloud.

SDK native Android được React Native autolinking tự liên kết, không cần Firebase.
Google login hiện chỉ hỗ trợ Android; Expo Go và các nền tảng khác hiển thị thông
báo khi bấm Google. iOS cần OAuth client và URL scheme riêng trước khi tích hợp.

Icon APK dùng `assets/images/app-icon.png` và `app-icon-foreground.png`, được
chuyển từ frame 48×48 lớn nhất của `favicon.ico`; foreground có khoảng trống để
không bị cắt bởi adaptive icon. Đổi icon hoặc thêm SDK native cần build APK mới.

Tài liệu: [Google backend authentication](https://developers.google.com/identity/sign-in/android/backend-auth),
[Google Sign-In configuration](https://react-native-google-signin.github.io/docs/setting-up/get-config-file)
và [Expo build process](https://docs.expo.dev/build-reference/android-builds/).

## Metro và monorepo

`metro.config.js` dùng cấu hình mặc định SDK 57, tự nhận diện workspace và đồng bộ
cách chọn thư viện JavaScript với native autolinking. Không cần hook
`link-expo-router.mjs` ở mobile hay tự khai báo `watchFolders`/`nodeModulesPaths`.

Nếu Metro đang chạy từ SDK 56, dừng rồi khởi động lại từ mobile:

```bash
cd mobile
npx expo start --clear
```

## Cài thêm package

Từ `mobile`, dùng bộ phiên bản Expo khuyến nghị và giữ cài đặt trong mobile:

```bash
npx expo install <package> --npm -- --workspaces=false
```

## Cập nhật native Android sau khi nâng SDK

Thư mục `android`/`ios` là output prebuild, đang được gitignore. Giữ bản sao
native cũ và debug keystore trước khi sinh lại nếu có chỉnh sửa thủ công.
Sau khi kiểm tra bản sao, chạy `npx expo prebuild --platform android --no-install`
để sinh project native tương ứng SDK 57 và package trong `app.json`.

Kiểm tra bằng `npx expo install --check`, `npx expo-doctor`, TypeScript, lint,
regression tests và bundle Android. Bundle thành công chưa thay thế việc biên dịch
Gradle hoặc thử Google login, thư viện ảnh và thanh toán thật trên điện thoại.
