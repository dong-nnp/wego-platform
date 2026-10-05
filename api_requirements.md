# 📋 Tài liệu yêu cầu API – WEGO Platform

> Phân tích và chuẩn hóa trực tiếp từ codebase: `api/src/modules/`, `mobile/src/features/`, và `prisma/schema.prisma`.  
> Base URL: `EXPO_PUBLIC_API_URL` / `NEXT_PUBLIC_API_URL` (mặc định `http://localhost:3000`).  
> Tất cả route nghiệp vụ nằm dưới prefix **`/api/v1/`** (riêng health check nằm tại `/health` và `/health/ready`).  
> Header mặc định: `Content-Type: application/json` và `Authorization: Bearer <accessToken>` khi cần xác thực.  
> 
> **Quy ước đặt tên field:** Khớp 1-1 với `schema.prisma` – tất cả field JSON đều dùng **camelCase**. Khóa chính `id` là **Int** (số nguyên tự tăng), ngoại trừ `googlePlaceId` là chuỗi (string) và `token` của Invite là chuỗi UUID.

---

## 1. 🔐 Authentication (`/api/v1/auth`)

### 1.1 Đăng ký tài khoản
```http
POST /api/v1/auth/register
```
**Request body**
```json
{
  "fullName": "Nguyen Van A",
  "email": "user@example.com",
  "password": "Password123@"
}
```
**Response 201 Created**
```json
{
  "accessToken": "jwt_token...",
  "refreshToken": "refresh_token...",
  "user": {
    "id": 1,
    "fullName": "Nguyen Van A",
    "email": "user@example.com",
    "avatarUrl": null,
    "isVerified": false,
    "status": "ACTIVE",
    "remainingTrips": 1
  }
}
```

### 1.2 Đăng nhập (Email & Password)
```http
POST /api/v1/auth/login
```
**Request body**
```json
{
  "email": "user@example.com",
  "password": "Password123@"
}
```
**Response 200 OK** (tương tự như đăng ký)

### 1.3 Làm mới Access Token (Refresh Token)
```http
POST /api/v1/auth/refresh
```
**Request body**
```json
{
  "refreshToken": "refresh_token_string"
}
```
**Response 200 OK**
```json
{
  "accessToken": "new_jwt_token...",
  "refreshToken": "new_refresh_token..."
}
```

### 1.4 Quên mật khẩu – Gửi mã OTP
```http
POST /api/v1/auth/forgot-password
```
**Request body**
```json
{
  "email": "user@example.com"
}
```
**Response 200 OK**
```json
{
  "message": "Nếu email tồn tại, mã xác thực OTP đã được gửi đến hộp thư."
}
```

### 1.5 Xác minh OTP quên mật khẩu
```http
POST /api/v1/auth/verify-otp
```
**Request body**
```json
{
  "email": "user@example.com",
  "otp": "123456"
}
```
**Response 200 OK**
```json
{
  "resetToken": "short_lived_reset_token..."
}
```

### 1.6 Đặt lại mật khẩu mới
```http
POST /api/v1/auth/reset-password
```
**Request body**
```json
{
  "resetToken": "short_lived_reset_token...",
  "newPassword": "NewPassword123@"
}
```
**Response 200 OK**
```json
{
  "message": "Mật khẩu đã được cập nhật thành công."
}
```

### 1.7 Đăng xuất (Thu hồi phiên)
```http
POST /api/v1/auth/logout
Authorization: Bearer <accessToken>
```
**Request body**
```json
{
  "refreshToken": "refresh_token_string"
}
```
**Response 204 No Content**

### 1.8 Đăng nhập bằng Google ID Token (Mobile native)
```http
POST /api/v1/auth/google
```
**Request body**
```json
{
  "idToken": "google_id_token_string"
}
```
**Response 200 OK**: Trả về `accessToken`, `refreshToken`, và `user`.

### 1.9 Google OAuth Redirect & Liên kết tài khoản
- `GET /api/v1/auth/google/callback?code=...&state=...`: Callback OAuth trên nền Web.
- `POST /api/v1/auth/google/link-account/start`: Bắt đầu liên kết tài khoản Google với tài khoản hiện tại.
- `GET /api/v1/auth/google/link-account/callback`: Callback xác nhận liên kết tài khoản.

---

## 2. 👤 User / Profile (`/api/v1/users`)

### 2.1 Lấy thông tin tài khoản cá nhân
```http
GET /api/v1/users/me
Authorization: Bearer <accessToken>
```
**Response 200 OK**
```json
{
  "id": 1,
  "fullName": "Nguyen Van A",
  "email": "user@example.com",
  "avatarUrl": "https://res.cloudinary.com/.../avatar.jpg",
  "phoneNumber": "0912345678",
  "dateOfBirth": "1998-05-15",
  "gender": "MALE",
  "role": "USER",
  "remainingTrips": 3,
  "isVerified": true,
  "status": "ACTIVE",
  "createdAt": "2026-01-01T00:00:00.000Z",
  "stats": {
    "tripsCount": 5,
    "reviewsCount": 12,
    "favoritesCount": 20
  }
}
```

### 2.2 Cập nhật thông tin cá nhân
```http
PATCH /api/v1/users/me
Authorization: Bearer <accessToken>
```
**Request body** (các trường tùy chọn)
```json
{
  "fullName": "Nguyen Van B",
  "avatarUrl": "https://res.cloudinary.com/.../new-avatar.jpg",
  "phoneNumber": "0987654321",
  "dateOfBirth": "1998-05-15",
  "gender": "MALE"
}
```

### 2.3 Lấy danh sách địa điểm yêu thích của tôi
```http
GET /api/v1/users/me/favorites?page=1&limit=10
Authorization: Bearer <accessToken>
```

### 2.4 Lấy danh sách đánh giá của tôi
```http
GET /api/v1/users/me/reviews?page=1&limit=10
Authorization: Bearer <accessToken>
```

### 2.5 Lấy các hoạt động gần đây của tôi
```http
GET /api/v1/users/me/activities?limit=5
Authorization: Bearer <accessToken>
```

### 2.6 Lấy điểm đến xuất hiện nhiều nhất của tôi
```http
GET /api/v1/users/me/top-destination
Authorization: Bearer <accessToken>
```

---

## 3. 🗺️ Places – Khám Phá & Địa Điểm (`/api/v1/places`)

### 3.1 Khám phá điểm đến xu hướng (Discovery)
```http
GET /api/v1/places/discovery?destination=Đà+Lạt
```

### 3.2 Khám phá trải nghiệm "Ăn gì, chơi đâu?" (Experiences)
```http
GET /api/v1/places/experiences?destination=Đà+Lạt&category=food
```
*Category hỗ trợ: `food`, `drink`, `dessert`, `workshop`, `photobooth`, `outdoor`, v.v.*

### 3.3 Tìm kiếm địa điểm
```http
GET /api/v1/places/search?q=cafe+da+lat&limit=10&lat=11.9404&lng=108.4583
```

### 3.4 Chi tiết địa điểm theo Google Place ID
```http
GET /api/v1/places/:googlePlaceId
```
Trả về thông tin chi tiết địa điểm, tọa độ, review tóm tắt, rating WEGO & Google, danh sách ảnh.

### 3.5 Danh sách ảnh của địa điểm
```http
GET /api/v1/places/:googlePlaceId/photos
```

### 3.6 Tải lên ảnh cho địa điểm
```http
POST /api/v1/places/:googlePlaceId/upload
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```
File key: `file` (tối đa 5MB, định dạng JPG/PNG/WebP).

### 3.7 Xóa ảnh khỏi địa điểm
```http
DELETE /api/v1/places/:googlePlaceId/photos/:photoId
Authorization: Bearer <accessToken>
```

### 3.8 Báo cáo địa điểm đóng cửa hoặc sai thông tin
```http
POST /api/v1/places/:googlePlaceId/report
Authorization: Bearer <accessToken>
```
Kích hoạt việc kiểm tra và làm mới cache địa điểm sớm từ Google API.

### 3.9 Proxy ảnh chống lỗi chặn hiển thị trên Mobile
```http
GET /api/v1/places/photo-proxy?url=<encoded_image_url>
```

### 3.10 Lưu / Bỏ lưu địa điểm yêu thích (Toggle Favorite)
```http
POST /api/v1/places/:id/favorite
Authorization: Bearer <accessToken>
```
*`:id` có thể là ID số trong PlaceCache hoặc chuỗi Google Place ID.*

---

## 4. ⭐ Reviews – Đánh Giá Địa Điểm (`/api/v1/places/:googlePlaceId/reviews`)

### 4.1 Danh sách đánh giá của địa điểm
```http
GET /api/v1/places/:googlePlaceId/reviews?page=1&limit=10
```

### 4.2 Lấy đánh giá của chính mình cho địa điểm
```http
GET /api/v1/places/:googlePlaceId/reviews/me
Authorization: Bearer <accessToken>
```

### 4.3 Tạo đánh giá mới
```http
POST /api/v1/places/:googlePlaceId/reviews
Authorization: Bearer <accessToken>
```
**Request body**
```json
{
  "rating": 5,
  "comment": "Quán view rất đẹp, đồ uống ngon!",
  "photoUrls": ["https://res.cloudinary.com/.../review1.jpg"],
  "spendingRange": "50K_150K"
}
```

### 4.4 Sửa đánh giá của mình
```http
PATCH /api/v1/places/:googlePlaceId/reviews/me
Authorization: Bearer <accessToken>
```

### 4.5 Xóa đánh giá của mình
```http
DELETE /api/v1/places/:googlePlaceId/reviews/me
Authorization: Bearer <accessToken>
```

---

## 5. 🤖 AI Chat & Conversations (`/api/v1/ai/conversations`)

### 5.1 Tạo cuộc hội thoại mới
```http
POST /api/v1/ai/conversations
Authorization: Bearer <accessToken>
```
**Request body** (tùy chọn)
```json
{
  "title": "Lên kế hoạch đi Đà Lạt",
  "tripId": 10
}
```

### 5.2 Danh sách cuộc hội thoại của tôi
```http
GET /api/v1/ai/conversations
Authorization: Bearer <accessToken>
```

### 5.3 Chi tiết cuộc hội thoại & lịch sử tin nhắn
```http
GET /api/v1/ai/conversations/:id
Authorization: Bearer <accessToken>
```

### 5.4 Gửi tin nhắn tới AI (Standard)
```http
POST /api/v1/ai/conversations/:id/messages
Authorization: Bearer <accessToken>
```
**Request body**
```json
{
  "content": "Gợi ý cho mình 3 quán cà phê ngắm hoàng hôn đẹp nhất"
}
```

### 5.5 Gửi tin nhắn tới AI dạng SSE Stream (Realtime)
```http
POST /api/v1/ai/conversations/:id/messages/stream
Authorization: Bearer <accessToken>
```
Trả về `text/event-stream` truyền dữ liệu chữ theo từng chunk thời gian thực.

### 5.6 Trích xuất thông tin chat sang Form tạo chuyến (Build Trip Draft Bridge)
```http
POST /api/v1/ai/conversations/:id/build-trip-draft
Authorization: Bearer <accessToken>
```
Trích xuất `destination`, `numberOfDays`, `budget`, `interests`, `travelCompanion` từ context chat để điền sẵn vào form. Có bộ nhớ đệm TTL 60s.

### 5.7 Xóa cuộc hội thoại (Chỉ cho phép Free-chat, không gắn tripId)
```http
DELETE /api/v1/ai/conversations/:id
Authorization: Bearer <accessToken>
```

---

## 6. ✈️ AI Trips & Quản Lý Lịch Trình

### 6.1 Khởi tạo lịch trình AI (`/api/v1/ai/trips`)
- `POST /api/v1/ai/trips/generate-trip`: Gửi yêu cầu sinh lịch trình. Trừ 1 credit, trả về `202 Accepted` + `tripId`.
- `GET /api/v1/ai/trips/generate-trip/:tripId/status`: Polling trạng thái (`GENERATING`, `DRAFT`, `GENERATION_FAILED`).
- `GET /api/v1/ai/trips/:tripId`: Lấy toàn bộ chi tiết chuyến đi, các ngày, địa điểm kèm giờ giấc, ảnh và cờ `isOwner`.
- `PATCH /api/v1/ai/trips/:tripId/confirm-plan`: Chốt kế hoạch DRAFT sang PLANNING.

### 6.2 Áp dụng đề xuất từ AI vào lịch trình
- `POST /api/v1/ai/trips/:tripId/apply-batch-suggestions`: Áp dụng danh sách địa điểm gợi ý vào các ngày.
- `POST /api/v1/ai/trips/:tripId/apply-day-plan`: Thay thế/cập nhật kế hoạch của một ngày cụ thể.
- `POST /api/v1/ai/trips/:tripId/apply-itinerary-proposal`: Áp dụng đề xuất toàn bộ chuyến đi kèm kiểm tra phiên bản `baseDayVersion`.

### 6.3 Thao tác chỉnh sửa địa điểm trong lịch trình
- `POST /api/v1/ai/trips/:tripId/days/:dayId/places`: Thêm địa điểm thủ công vào ngày + dồn giờ cascade.
- `PATCH /api/v1/ai/trips/:tripId/places/reorder`: Kéo thả sắp xếp lại thứ tự / đổi ngày + dồn giờ cascade.
- `PATCH /api/v1/ai/trips/:tripId/places/:placeId`: Cập nhật ghi chú, thời lượng dừng chân, giờ bắt đầu.
- `DELETE /api/v1/ai/trips/:tripId/places/:placeId`: Xóa địa điểm khỏi ngày.
- `PATCH /api/v1/ai/trips/:tripId/days/:dayId/dismiss-meal-warning`: Ẩn cảnh báo thiếu bữa ăn (sáng/trưa/tối) của ngày.
- `POST /api/v1/ai/trips/:tripId/messages/:messageId/undo-edit`: Hoàn tác lịch trình về snapshot trước khi AI sửa đổi.
- `POST /api/v1/ai/trips/:tripId/convert-credit-to-edits`: Đổi 1 credit tạo chuyến thành +5 lượt chỉnh sửa AI.

### 6.4 Góp ý địa điểm từ thành viên (Trip Suggestions)
- `POST /api/v1/ai/trips/:tripId/suggestions`: Thành viên tạo góp ý địa điểm.
- `GET /api/v1/ai/trips/:tripId/suggestions`: Xem danh sách góp ý (`PENDING`, `APPLIED`, `DISMISSED`).
- `DELETE /api/v1/ai/trips/:tripId/suggestions/:id`: Rút lại góp ý của chính mình.
- `PATCH /api/v1/ai/trips/:tripId/suggestions/:id/status`: Chủ chuyến đi duyệt (`APPLIED`) hoặc từ chối (`DISMISSED`).
- `POST /api/v1/ai/trips/:tripId/add-suggested-places`: Thêm địa điểm đã duyệt vào lịch trình.

### 6.5 Quản lý vòng đời chuyến đi (`/api/v1/trips`)
- `GET /api/v1/trips?role=ALL&status=PLANNING&page=1&limit=10`: Danh sách chuyến đi của tôi.
- `PATCH /api/v1/trips/:tripId`: Cập nhật tiêu đề, ngày, ngân sách, quyền riêng tư.
- `PATCH /api/v1/trips/:tripId/complete`: Đánh dấu chuyến đi đã hoàn thành (`COMPLETED`).
- `DELETE /api/v1/trips/:tripId`: Xóa vĩnh viễn chuyến đi (kèm toàn bộ ngày, tin nhắn, thành viên).
- `POST /api/v1/trips/:tripId/days`: Thêm ngày mới vào cuối lịch trình.
- `DELETE /api/v1/trips/:tripId/days/:dayId`: Xóa một ngày và dồn thứ tự các ngày sau.

### 6.6 Lời mời & Thành viên nhóm (`/api/v1/trips`)
- `POST /api/v1/trips/:tripId/invites`: Tạo link mời và mã QR (mặc định hết hạn sau 7 ngày).
- `GET /api/v1/trips/:tripId/invites`: Xem các link mời đang active.
- `DELETE /api/v1/trips/:tripId/invites/:inviteId`: Thu hồi link mời.
- `GET /api/v1/trips/invites/:token`: Xem trước tóm tắt chuyến đi (Public, không cần đăng nhập).
- `POST /api/v1/trips/invites/:token/accept`: Chấp nhận tham gia chuyến đi.
- `GET /api/v1/trips/:tripId/members`: Xem danh sách thành viên.
- `DELETE /api/v1/trips/:tripId/members/:memberId`: Xóa thành viên khỏi chuyến đi (chỉ chủ sở hữu).
- `POST /api/v1/trips/:tripId/leave`: Thành viên tự rời khỏi chuyến đi.

### 6.7 Quản lý chi phí chuyến đi (`/api/v1/trips/:tripId/expenses`)
- `GET /api/v1/trips/:tripId/expenses`: Xem danh sách chi tiêu và thống kê ngân sách thực tế.
- `POST /api/v1/trips/:tripId/expenses`: Thêm khoản chi tiêu mới. Phân loại: `FOOD`, `TRANSPORT`, `LODGING`, `ACTIVITY`, `SHOPPING`, `OTHER`.
- `PATCH /api/v1/trips/:tripId/expenses/:expenseId`: Sửa khoản chi tiêu.
- `DELETE /api/v1/trips/:tripId/expenses/:expenseId`: Xóa khoản chi tiêu.

---

## 7. 👥 Community – Bài Đăng Cộng Đồng (`/api/v1/community/posts`)

- `GET /api/v1/community/posts?sort=popular&limit=10&offset=0`: Danh sách bài viết công khai.
- `GET /api/v1/community/posts/:id`: Chi tiết bài đăng, tác giả, lượt like, kèm lịch trình đính kèm nếu có.
- `POST /api/v1/community/posts`: Đăng bài chia sẻ từ một chuyến đi của mình.
- `PATCH /api/v1/community/posts/:id`: Cập nhật tiêu đề, nội dung, ảnh bìa, quyền hiển thị.
- `DELETE /api/v1/community/posts/:id`: Xóa bài đăng (Soft delete).
- `POST /api/v1/community/posts/:id/clone`: **Sao chép (clone)** toàn bộ lịch trình của bài viết thành chuyến đi cá nhân của tôi.
- `POST /api/v1/community/posts/:id/likes`: Thả tim bài đăng.
- `DELETE /api/v1/community/posts/:id/likes`: Bỏ tim bài đăng.
- `GET /api/v1/community/posts/:id/comments?limit=20&offset=0`: Danh sách bình luận.
- `POST /api/v1/community/posts/:id/comments`: Gửi bình luận.
- `DELETE /api/v1/community/posts/:postId/comments/:commentId`: Xóa bình luận của mình.

---

## 8. 🔔 Notifications – Thông Báo (`/api/v1/notifications`)

- `GET /api/v1/notifications?page=1&limit=20`: Danh sách thông báo cá nhân.
- `PATCH /api/v1/notifications/read-all`: Đánh dấu tất cả thông báo là đã đọc.
- `PATCH /api/v1/notifications/:id/read`: Đánh dấu một thông báo là đã đọc.

---

## 9. 💳 Payment & Gói Nâng Cấp (`/api/v1/payments`)

- `GET /api/v1/payments/packages`: Danh sách gói nâng cấp credit tạo chuyến (`STARTER`, `EXPLORER`, `GROUP`).
- `POST /api/v1/payments/payos/checkout`: Tạo link thanh toán payOS. Body: `{ "tripPackageId": 1 }`.
- `POST /api/v1/payments/payos/webhook`: Webhook nhận xác thực thanh toán từ cổng payOS.
- `GET /api/v1/payments/:id`: Xem thông tin và trạng thái đơn thanh toán của mình.
- `POST /api/v1/payments/:id/sync`: Đồng bộ lại trạng thái thanh toán từ payOS nếu webhook bị trễ.

---

## 10. 📤 File & Media Upload (`/api/v1/upload`)

- `POST /api/v1/upload?purpose=AVATAR`: Upload ảnh định dạng JPG/PNG/WebP (tối đa 10MB).
- `POST /api/v1/upload/media?purpose=POST_MEDIA`: Upload ảnh hoặc video ngắn (tối đa 50MB, video tối đa 60 giây).
*Hỗ trợ các mục đích (`UploadPurpose`): `AVATAR`, `REVIEW`, `POST_COVER`, `POST_MEDIA`.*

---

## 11. 🩺 Health Check (Không có prefix `/api/v1`)

- `GET /health`: Liveness check (200 OK khi web server NestJS đang chạy).
- `GET /health/ready`: Readiness check (200 OK khi kết nối PostgreSQL sẵn sàng, 503 Service Unavailable khi mất kết nối database).

---

## 12. 🗂️ Bảng Tổng Hợp Toàn Bộ Endpoints Trong Codebase

| Method | Path | Auth | Mô tả |
|---|---|:---:|---|
| **POST** | `/api/v1/auth/register` | ❌ | Đăng ký tài khoản |
| **POST** | `/api/v1/auth/login` | ❌ | Đăng nhập email/mật khẩu |
| **POST** | `/api/v1/auth/refresh` | ❌ | Refresh token |
| **POST** | `/api/v1/auth/forgot-password` | ❌ | Gửi OTP qua email |
| **POST** | `/api/v1/auth/verify-otp` | ❌ | Xác thực OTP |
| **POST** | `/api/v1/auth/reset-password` | ❌ | Đặt lại mật khẩu |
| **POST** | `/api/v1/auth/logout` | ✅ | Đăng xuất / hủy refresh token |
| **POST** | `/api/v1/auth/google` | ❌ | Đăng nhập Google ID token (Mobile) |
| **GET** | `/api/v1/auth/google/callback` | ❌ | Google OAuth redirect (Web) |
| **POST** | `/api/v1/auth/google/link-account/start` | ✅ | Bắt đầu liên kết Google |
| **GET** | `/api/v1/auth/google/link-account/callback` | ❌ | Callback liên kết Google |
| **GET** | `/api/v1/users/me` | ✅ | Thông tin cá nhân |
| **PATCH** | `/api/v1/users/me` | ✅ | Cập nhật thông tin cá nhân |
| **GET** | `/api/v1/users/me/favorites` | ✅ | Danh sách địa điểm đã lưu |
| **GET** | `/api/v1/users/me/reviews` | ✅ | Danh sách review của tôi |
| **GET** | `/api/v1/users/me/activities` | ✅ | Hoạt động gần đây |
| **GET** | `/api/v1/users/me/top-destination` | ✅ | Điểm đến hàng đầu |
| **GET** | `/api/v1/places/discovery` | ❌ | Điểm đến xu hướng |
| **POST** | `/api/v1/places/discovery/refresh` | ✅ | Làm mới điểm xu hướng (Admin) |
| **GET** | `/api/v1/places/experiences` | ❌ | Khám phá trải nghiệm ăn/chơi |
| **POST** | `/api/v1/places/experiences/refresh` | ❌ | Làm mới trải nghiệm |
| **GET** | `/api/v1/places/search` | ❌ | Tìm kiếm địa điểm |
| **GET** | `/api/v1/places/photo-proxy` | ❌ | Proxy ảnh an toàn |
| **GET** | `/api/v1/places/:googlePlaceId` | ❌ | Chi tiết địa điểm theo Google ID |
| **GET** | `/api/v1/places/:googlePlaceId/photos` | ❌ | Danh sách ảnh địa điểm |
| **POST** | `/api/v1/places/:googlePlaceId/upload` | ✅ | Upload ảnh cho địa điểm |
| **DELETE** | `/api/v1/places/:googlePlaceId/photos/:photoId` | ✅ | Xóa ảnh khỏi địa điểm |
| **POST** | `/api/v1/places/:googlePlaceId/report` | ✅ | Báo cáo sai thông tin địa điểm |
| **POST** | `/api/v1/places/:id/favorite` | ✅ | Toggle lưu/bỏ lưu yêu thích |
| **GET** | `/api/v1/places/:googlePlaceId/reviews` | ❌ | Đánh giá của địa điểm |
| **GET** | `/api/v1/places/:googlePlaceId/reviews/me` | ✅ | Đánh giá của tôi cho địa điểm |
| **POST** | `/api/v1/places/:googlePlaceId/reviews` | ✅ | Tạo đánh giá mới |
| **PATCH** | `/api/v1/places/:googlePlaceId/reviews/me` | ✅ | Sửa đánh giá của tôi |
| **DELETE** | `/api/v1/places/:googlePlaceId/reviews/me` | ✅ | Xóa đánh giá của tôi |
| **POST** | `/api/v1/ai/conversations` | ✅ | Tạo cuộc hội thoại AI |
| **GET** | `/api/v1/ai/conversations` | ✅ | DS cuộc hội thoại |
| **GET** | `/api/v1/ai/conversations/:id` | ✅ | Chi tiết & messages hội thoại |
| **POST** | `/api/v1/ai/conversations/:id/messages` | ✅ | Gửi tin nhắn chat |
| **POST** | `/api/v1/ai/conversations/:id/messages/stream` | ✅ | Stream tin nhắn chat SSE |
| **POST** | `/api/v1/ai/conversations/:id/build-trip-draft` | ✅ | Trích xuất context tạo chuyến |
| **DELETE** | `/api/v1/ai/conversations/:id` | ✅ | Xóa cuộc hội thoại |
| **POST** | `/api/v1/ai/trips/generate-trip` | ✅ | Sinh lịch trình AI |
| **GET** | `/api/v1/ai/trips/generate-trip/:tripId/status` | ✅ | Trạng thái sinh lịch trình |
| **GET** | `/api/v1/ai/trips/:tripId` | ✅ | Chi tiết lịch trình AI |
| **PATCH** | `/api/v1/ai/trips/:tripId/confirm-plan` | ✅ | Chốt kế hoạch DRAFT → PLANNING |
| **POST** | `/api/v1/ai/trips/:tripId/apply-batch-suggestions` | ✅ | Áp dụng loạt đề xuất AI |
| **POST** | `/api/v1/ai/trips/:tripId/apply-day-plan` | ✅ | Áp dụng kế hoạch ngày AI |
| **POST** | `/api/v1/ai/trips/:tripId/apply-itinerary-proposal` | ✅ | Áp dụng toàn bộ proposal AI |
| **POST** | `/api/v1/ai/trips/:tripId/days/:dayId/places` | ✅ | Thêm địa điểm thủ công |
| **PATCH** | `/api/v1/ai/trips/:tripId/places/reorder` | ✅ | Kéo thả đổi thứ tự địa điểm |
| **PATCH** | `/api/v1/ai/trips/:tripId/places/:placeId` | ✅ | Sửa chi tiết địa điểm |
| **DELETE** | `/api/v1/ai/trips/:tripId/places/:placeId` | ✅ | Xóa địa điểm khỏi ngày |
| **PATCH** | `/api/v1/ai/trips/:tripId/days/:dayId/dismiss-meal-warning` | ✅ | Ẩn cảnh báo bữa ăn |
| **POST** | `/api/v1/ai/trips/:tripId/messages/:messageId/undo-edit` | ✅ | Hoàn tác AI edit |
| **POST** | `/api/v1/ai/trips/:tripId/convert-credit-to-edits` | ✅ | Đổi credit sang lượt sửa AI |
| **POST** | `/api/v1/ai/trips/:tripId/suggestions` | ✅ | Góp ý địa điểm |
| **GET** | `/api/v1/ai/trips/:tripId/suggestions` | ✅ | Danh sách góp ý |
| **DELETE** | `/api/v1/ai/trips/:tripId/suggestions/:id` | ✅ | Rút lại góp ý |
| **PATCH** | `/api/v1/ai/trips/:tripId/suggestions/:id/status` | ✅ | Duyệt/từ chối góp ý |
| **POST** | `/api/v1/ai/trips/:tripId/add-suggested-places` | ✅ | Thêm place góp ý vào lịch trình |
| **GET** | `/api/v1/trips` | ✅ | Danh sách chuyến đi của tôi |
| **PATCH** | `/api/v1/trips/:tripId` | ✅ | Sửa thông tin chuyến đi |
| **PATCH** | `/api/v1/trips/:tripId/complete` | ✅ | Đánh dấu hoàn thành chuyến đi |
| **DELETE** | `/api/v1/trips/:tripId` | ✅ | Xóa vĩnh viễn chuyến đi |
| **POST** | `/api/v1/trips/:tripId/days` | ✅ | Thêm ngày vào chuyến đi |
| **DELETE** | `/api/v1/trips/:tripId/days/:dayId` | ✅ | Xóa ngày khỏi chuyến đi |
| **POST** | `/api/v1/trips/:tripId/invites` | ✅ | Tạo link mời & QR |
| **GET** | `/api/v1/trips/:tripId/invites` | ✅ | DS link mời đang active |
| **DELETE** | `/api/v1/trips/:tripId/invites/:inviteId` | ✅ | Thu hồi link mời |
| **GET** | `/api/v1/trips/invites/:token` | ❌ | Xem trước lời mời (Public) |
| **POST** | `/api/v1/trips/invites/:token/accept` | ✅ | Chấp nhận tham gia chuyến đi |
| **GET** | `/api/v1/trips/:tripId/members` | ✅ | Xem DS thành viên |
| **DELETE** | `/api/v1/trips/:tripId/members/:memberId` | ✅ | Xóa thành viên khỏi trip |
| **POST** | `/api/v1/trips/:tripId/leave` | ✅ | Rời khỏi chuyến đi |
| **GET** | `/api/v1/trips/:tripId/expenses` | ✅ | DS chi phí chuyến đi |
| **POST** | `/api/v1/trips/:tripId/expenses` | ✅ | Thêm khoản chi tiêu |
| **PATCH** | `/api/v1/trips/:tripId/expenses/:expenseId` | ✅ | Sửa khoản chi tiêu |
| **DELETE** | `/api/v1/trips/:tripId/expenses/:expenseId` | ✅ | Xóa khoản chi tiêu |
| **GET** | `/api/v1/community/posts` | ❌ | DS bài đăng cộng đồng |
| **GET** | `/api/v1/community/posts/:id` | ❌ / ✅ | Chi tiết bài đăng |
| **POST** | `/api/v1/community/posts` | ✅ | Đăng bài viết mới |
| **PATCH** | `/api/v1/community/posts/:id` | ✅ | Cập nhật bài viết |
| **DELETE** | `/api/v1/community/posts/:id` | ✅ | Xóa bài viết |
| **POST** | `/api/v1/community/posts/:id/clone` | ✅ | Clone lịch trình về cá nhân |
| **POST** | `/api/v1/community/posts/:id/likes` | ✅ | Like bài viết |
| **DELETE** | `/api/v1/community/posts/:id/likes` | ✅ | Bỏ like bài viết |
| **GET** | `/api/v1/community/posts/:id/comments` | ❌ | DS bình luận |
| **POST** | `/api/v1/community/posts/:id/comments` | ✅ | Viết bình luận |
| **DELETE** | `/api/v1/community/posts/:postId/comments/:commentId` | ✅ | Xóa bình luận |
| **GET** | `/api/v1/notifications` | ✅ | Danh sách thông báo |
| **PATCH** | `/api/v1/notifications/read-all` | ✅ | Đánh dấu đọc tất cả |
| **PATCH** | `/api/v1/notifications/:id/read` | ✅ | Đánh dấu đọc 1 thông báo |
| **GET** | `/api/v1/payments/packages` | ❌ | Danh sách gói nâng cấp |
| **POST** | `/api/v1/payments/payos/checkout` | ✅ | Tạo thanh toán payOS |
| **POST** | `/api/v1/payments/payos/webhook` | ❌ | Webhook xử lý thanh toán payOS |
| **GET** | `/api/v1/payments/:id` | ✅ | Chi tiết đơn thanh toán |
| **POST** | `/api/v1/payments/:id/sync` | ✅ | Đồng bộ trạng thái đơn payOS |
| **POST** | `/api/v1/upload` | ✅ | Upload hình ảnh (max 10MB) |
| **POST** | `/api/v1/upload/media` | ✅ | Upload hình ảnh hoặc video (max 50MB) |
| **GET** | `/health` | ❌ | Liveness check |
| **GET** | `/health/ready` | ❌ | Readiness check (PostgreSQL) |

---

## 13. ⚠️ Quy ước lỗi (Error Handling)

Tất cả các exception ném ra từ backend đều được chuẩn hóa qua `AllExceptionsFilter` theo format `ApiErrorBody`:

```json
{
  "statusCode": 400,
  "message": "Email không hợp lệ hoặc đã tồn tại",
  "error": "Bad Request",
  "path": "/api/v1/auth/login",
  "timestamp": "2026-10-01T12:00:00.000Z"
}
```

* `message` có thể là `string` hoặc mảng `string[]` khi gặp lỗi xác thực ClassValidator.
* Mã lỗi chuẩn:
  - **400** – Bad Request / Validation error.
  - **401** – Unauthorized (Token thiếu, sai, hoặc hết hạn).
  - **403** – Forbidden (Không có quyền thao tác trên tài nguyên của người khác, hoặc tài khoản bị khóa).
  - **404** – Not Found (Không tìm thấy tài nguyên).
  - **409** – Conflict (Xung đột dữ liệu: email đã đăng ký, đã review địa điểm này rồi, xung đột phiên bản lịch trình OCC).
  - **422** – Unprocessable Entity (Vi phạm logic nghiệp vụ: hết credit tạo chuyến đi).
  - **429** – Too Many Requests (Vượt quá rate limit upload, chat hoặc burst tin nhắn).
  - **500** – Internal Server Error (Lỗi máy chủ nội bộ).

---

## 14. 📝 Ghi Chú Kỹ Thuật

1. **Phân trang:**
   - Các module `Users` (`favorites`, `reviews`), `Reviews`, và `Trips` phân trang theo **`page` & `limit`**.
   - Module `Community` (`posts`, `comments`) phân trang theo **`limit` & `offset`**.
2. **Enums Prisma chuẩn trong Database:**
   - `Role`: `ADMIN | MODERATOR | USER`
   - `UserStatus`: `ACTIVE | BANNED | DELETED`
   - `Gender`: `MALE | FEMALE | OTHER`
   - `TripStatus`: `DRAFT | GENERATING | GENERATION_FAILED | PLANNING | COMPLETED | CANCELLED`
   - `TripVisibility`: `PRIVATE | PUBLIC`
   - `TripPackageCode`: `STARTER | EXPLORER | GROUP`
   - `PaymentMethod`: `MOMO | VNPAY | VISA | MASTERCARD | PAYOS`
   - `PaymentStatus`: `PENDING | SUCCESS | FAILED | CANCELLED | EXPIRED | REFUNDED`
   - `MediaType`: `IMAGE | VIDEO`
   - `UploadPurpose`: `AVATAR | REVIEW | POST_COVER | POST_MEDIA`
   - `ExpenseCategory`: `FOOD | TRANSPORT | LODGING | ACTIVITY | SHOPPING | OTHER`
3. **AI Pipeline & Prompt Caching:**
   - Groq Service sử dụng model `openai/gpt-oss-120b` với kiến trúc System Prefix tĩnh ở đầu để tối ưu hóa Automatic KV Prompt Caching.
   - Các tác vụ trích xuất context như `build-trip-draft` được lưu tạm tại In-Memory Response Cache trong 60 giây.
   - Hỗ trợ SSE Streaming cho tin nhắn chat qua `POST /api/v1/ai/conversations/:id/messages/stream`.
