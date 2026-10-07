# WEGO Admin MVP — Yêu cầu tính năng và danh sách API

> Tài liệu này mô tả phạm vi admin cốt lõi và toàn bộ API cần thiết để triển khai.  
> Mục tiêu là đủ để vận hành WeGo an toàn, không mở rộng sang CMS, marketing hoặc analytics nâng cao.

## 1. Hiện trạng project

- Backend: NestJS, Prisma và PostgreSQL.
- Ứng dụng người dùng chính: mobile Expo.
- Web Next.js hiện mới là khung cơ bản, phù hợp để xây admin portal.
- Database đã có role `ADMIN`, `MODERATOR`, `USER`.
- Đã có `JwtAuthGuard`, `RolesGuard` và decorator `@Roles()`.
- User đã có trạng thái `ACTIVE`, `BANNED`, `DELETED`.
- Bài cộng đồng và review đã có trạng thái `ACTIVE`, `HIDDEN`, `DELETED`.
- Thanh toán đã có trạng thái `PENDING`, `SUCCESS`, `FAILED`, `CANCELLED`, `EXPIRED`, `REFUNDED`.
- `TripQuotaLog` đã có action `ADMIN_ADJUST`, nhưng chưa có API admin để điều chỉnh credit.
- Place đã có một số API admin để refresh Google, refresh Discovery, seed và cleanup cache.
- Chức năng báo sai địa điểm hiện chỉ kích hoạt refresh Google, chưa lưu report để admin xử lý.
- Chưa có module admin tập trung, trang admin, content report, closure report hoặc admin audit log.
- Response đăng nhập và `GET /users/me` hiện chưa trả role, vì vậy admin web cần một API xác nhận phiên admin riêng.

## 2. Phạm vi Admin MVP

Admin MVP chỉ gồm:

1. Đăng nhập và xác nhận quyền admin.
2. Trang tổng quan tối giản.
3. Quản lý người dùng và credit.
4. Kiểm duyệt nội dung bị báo cáo.
5. Quản lý địa điểm và báo cáo đóng cửa.
6. Đối soát thanh toán.
7. Audit log cho thao tác quản trị.

Admin chỉ được xây trên web. Không xây admin trên mobile.

## 3. Quy ước API chung

- Base URL nghiệp vụ: `/api/v1`.
- API quản trị mới đặt dưới `/api/v1/admin`.
- Tất cả API `/admin` bắt buộc dùng `JwtAuthGuard`, `RolesGuard` và role `ADMIN`.
- API report do người dùng gửi chỉ cần đăng nhập bằng `JwtAuthGuard`.
- Frontend không được xem việc ẩn nút là biện pháp phân quyền.
- Danh sách phải phân trang, lọc và sắp xếp ở backend.
- Pagination thống nhất gồm `data` và `meta` với `total`, `page`, `limit`, `totalPages`.
- Thời gian trả về theo ISO 8601.
- Mọi thao tác admin làm thay đổi dữ liệu phải nhận `reason` hoặc `resolutionNote` và tạo audit log.
- Các thao tác ghi nhiều bảng hoặc check-then-update phải nằm trong transaction.
- Không trả `passwordHash`, refresh token, OTP hash, secret hoặc dữ liệu xác thực nhạy cảm.
- Không tạo API cho phép admin gửi thẳng trạng thái `SUCCESS` vào payment.

## 4. API hiện có được tái sử dụng

| Method | Endpoint | Quyền | Mục đích | Ghi chú |
| --- | --- | --- | --- | --- |
| POST | `/api/v1/auth/login` | Public | Đăng nhập admin | Tái sử dụng đăng nhập hiện tại |
| POST | `/api/v1/auth/refresh` | Refresh token | Làm mới access token | Tái sử dụng |
| POST | `/api/v1/auth/logout` | Đã đăng nhập | Đăng xuất | Tái sử dụng |
| POST | `/api/v1/places/discovery/refresh` | ADMIN | Làm mới Discovery Places | Đã có |
| POST | `/api/v1/places/:googlePlaceId/refresh` | ADMIN | Force refresh một địa điểm từ Google | Đã có |
| DELETE | `/api/v1/places/:googlePlaceId/photos/:photoId` | Chủ ảnh hoặc ADMIN | Xóa ảnh địa điểm | Đã hỗ trợ ADMIN ở service |
| GET | `/api/v1/payments/packages` | Public | Lấy thông tin gói credit | Chỉ dùng để hiển thị tham chiếu khi cần |

Không đưa API seed và cleanup cache vào giao diện admin MVP. Hai API này chỉ dành cho vận hành kỹ thuật.

## 5. Tổng hợp API mới cần xây

| Nhóm | Method | Endpoint | Mục đích |
| --- | --- | --- | --- |
| Phiên admin | GET | `/api/v1/admin/me` | Xác nhận access token hiện tại thuộc ADMIN |
| Dashboard | GET | `/api/v1/admin/dashboard` | Lấy số việc đang chờ xử lý |
| User | GET | `/api/v1/admin/users` | Danh sách và tìm kiếm user |
| User | GET | `/api/v1/admin/users/:userId` | Chi tiết user |
| User | PATCH | `/api/v1/admin/users/:userId/status` | Khóa hoặc mở khóa user |
| User | POST | `/api/v1/admin/users/:userId/credit-adjustments` | Cộng hoặc trừ credit |
| User | GET | `/api/v1/admin/users/:userId/quota-logs` | Lịch sử credit có phân trang |
| Report | POST | `/api/v1/content-reports` | User báo cáo nội dung |
| Moderation | GET | `/api/v1/admin/content-reports` | Danh sách content report |
| Moderation | GET | `/api/v1/admin/content-reports/:reportId` | Chi tiết report và nội dung liên quan |
| Moderation | PATCH | `/api/v1/admin/content-reports/:reportId/resolve` | Xử lý hoặc bác report |
| Moderation | PATCH | `/api/v1/admin/community/posts/:postId/status` | Ẩn hoặc khôi phục bài cộng đồng |
| Moderation | PATCH | `/api/v1/admin/reviews/:reviewId/status` | Ẩn hoặc khôi phục review |
| Moderation | DELETE | `/api/v1/admin/comments/:commentId` | Xóa bình luận vi phạm |
| Place | GET | `/api/v1/admin/places` | Danh sách PlaceCache |
| Place | GET | `/api/v1/admin/places/:placeCacheId` | Chi tiết PlaceCache cho admin |
| Place | PATCH | `/api/v1/admin/places/:placeCacheId/curation` | Bật hoặc tắt `isCurated` |
| Closure report | POST | `/api/v1/places/:googlePlaceId/closure-reports` | User báo địa điểm đóng cửa |
| Closure report | GET | `/api/v1/admin/closure-reports` | Danh sách báo cáo đóng cửa |
| Closure report | GET | `/api/v1/admin/closure-reports/:reportId` | Chi tiết báo cáo đóng cửa |
| Closure report | PATCH | `/api/v1/admin/closure-reports/:reportId/resolve` | Xác nhận hoặc bác báo cáo đóng cửa |
| Payment | GET | `/api/v1/admin/payments` | Danh sách thanh toán |
| Payment | GET | `/api/v1/admin/payments/:paymentId` | Chi tiết thanh toán và quota log |
| Payment | POST | `/api/v1/admin/payments/:paymentId/sync` | Đối soát payment với payOS |
| Audit | GET | `/api/v1/admin/audit-logs` | Tra cứu lịch sử thao tác admin |

Tổng cộng cần xây **25 API mới**, trong đó có **2 API dành cho user gửi report** và **23 API admin**.

## 6. Chi tiết API nền tảng và dashboard

### 6.1. Xác nhận phiên admin

#### `GET /api/v1/admin/me`

- Quyền: `ADMIN`.
- Mục đích: xác nhận token hiện tại là phiên admin hợp lệ.
- Response tối thiểu:
  - `id`
  - `fullName`
  - `email`
  - `role`
  - `status`
- Nếu token hợp lệ nhưng không phải ADMIN: trả `403`.
- Nếu token hết hạn hoặc user đã bị khóa: trả `401`.

### 6.2. Dashboard tối giản

#### `GET /api/v1/admin/dashboard`

- Quyền: `ADMIN`.
- Response chỉ gồm:
  - Số content report `PENDING`.
  - Số closure report `PENDING`.
  - Số payment `PENDING` đã quá hạn hoặc cần sync.
  - Số trip `GENERATION_FAILED` trong 24 giờ gần nhất.
  - Tổng user đang `BANNED`.
- Không trả chuỗi dữ liệu biểu đồ hoặc thống kê tăng trưởng.

## 7. API quản lý người dùng và credit

### 7.1. Danh sách user

#### `GET /api/v1/admin/users`

- Quyền: `ADMIN`.
- Query:
  - `page`, `limit`.
  - `search`: tìm theo email hoặc họ tên.
  - `status`: `ACTIVE`, `BANNED`, `DELETED`.
  - `role`: tùy chọn, chủ yếu để loại ADMIN khỏi danh sách thao tác.
  - `sort`: mặc định user mới nhất trước.
- Mỗi item tối thiểu gồm:
  - `id`, `fullName`, `email`, `role`, `status`.
  - `isVerified`, `remainingTrips`, `createdAt`.
  - Số trip, review và bài cộng đồng.

### 7.2. Chi tiết user

#### `GET /api/v1/admin/users/:userId`

- Quyền: `ADMIN`.
- Response gồm:
  - Thông tin tài khoản không nhạy cảm.
  - Số trip, review, post và payment.
  - Các payment gần nhất.
  - Các quota log gần nhất.
- Không trả password, token hoặc OTP.

### 7.3. Khóa hoặc mở khóa user

#### `PATCH /api/v1/admin/users/:userId/status`

- Quyền: `ADMIN`.
- Request:
  - `status`: chỉ nhận `ACTIVE` hoặc `BANNED`.
  - `reason`: bắt buộc.
- Khi chuyển sang `BANNED`:
  - Tăng `authVersion`.
  - Revoke toàn bộ refresh token của user.
  - Tạo admin audit log.
- Không cho admin tự khóa chính mình.
- Không cho thay đổi trạng thái của một ADMIN khác trong MVP.
- Không dùng API này để chuyển user sang `DELETED`.

### 7.4. Điều chỉnh credit

#### `POST /api/v1/admin/users/:userId/credit-adjustments`

- Quyền: `ADMIN`.
- Request:
  - `changeTrips`: số nguyên khác 0; số dương để cộng, số âm để trừ.
  - `reason`: bắt buộc.
- Response gồm `beforeTrips`, `changeTrips`, `afterTrips` và quota log vừa tạo.
- Không cho `afterTrips` nhỏ hơn 0.
- Cập nhật user, tạo `TripQuotaLog` với action `ADMIN_ADJUST` và tạo admin audit log trong cùng transaction.
- Không cho điều chỉnh credit của ADMIN khác trong MVP.

### 7.5. Lịch sử credit

#### `GET /api/v1/admin/users/:userId/quota-logs`

- Quyền: `ADMIN`.
- Query: `page`, `limit`, `action`, `from`, `to`.
- Response có payment và trip liên quan nếu tồn tại.
- Chỉ đọc, không có API sửa hoặc xóa quota log.

## 8. API report và kiểm duyệt nội dung

### 8.1. User gửi content report

#### `POST /api/v1/content-reports`

- Quyền: user đã đăng nhập.
- Request:
  - `targetType`: `POST`, `COMMENT`, `REVIEW`, `PLACE_PHOTO`.
  - `targetId`: id nội dung bị báo cáo.
  - `reason`: `SPAM`, `HARASSMENT`, `INAPPROPRIATE`, `MISINFORMATION`, `COPYRIGHT`, `OTHER`.
  - `note`: tùy chọn, giới hạn độ dài.
- Backend phải kiểm tra target tồn tại và user không report nội dung đã bị xóa.
- Một user không được gửi trùng cùng `targetType`, `targetId` và `reason`.
- User không được report nội dung do chính mình tạo.
- Tạo report với trạng thái `PENDING`.

### 8.2. Danh sách moderation queue

#### `GET /api/v1/admin/content-reports`

- Quyền: `ADMIN`.
- Query:
  - `page`, `limit`.
  - `status`: mặc định `PENDING`.
  - `targetType`, `reason`.
  - `from`, `to`.
  - `sort`: mặc định nhiều report nhất rồi mới nhất.
- Danh sách nên gom theo cùng target.
- Mỗi item gồm nội dung tóm tắt, tác giả nội dung, `reportCount`, các reason và report mới nhất.

### 8.3. Chi tiết content report

#### `GET /api/v1/admin/content-reports/:reportId`

- Quyền: `ADMIN`.
- Response gồm:
  - Nội dung đầy đủ bị báo cáo.
  - Tác giả nội dung.
  - Tất cả report của cùng target.
  - Trạng thái hiện tại của target.
  - Lịch sử xử lý liên quan.

### 8.4. Xử lý content report

#### `PATCH /api/v1/admin/content-reports/:reportId/resolve`

- Quyền: `ADMIN`.
- Request:
  - `decision`: `RESOLVED` hoặc `DISMISSED`.
  - `moderationAction`: `HIDE`, `DELETE` hoặc `NONE`.
  - `resolutionNote`: bắt buộc.
- Backend chỉ chấp nhận action phù hợp:
  - Post và review: `HIDE` hoặc `NONE`.
  - Comment và place photo: `DELETE` hoặc `NONE`.
- Nếu xử lý vi phạm, thay đổi target và resolve tất cả report `PENDING` của cùng target trong một transaction.
- Nếu bác report, giữ nguyên target và chuyển các report liên quan sang `DISMISSED`.
- Luôn tạo admin audit log.

### 8.5. Ẩn hoặc khôi phục bài cộng đồng

#### `PATCH /api/v1/admin/community/posts/:postId/status`

- Quyền: `ADMIN`.
- Request: `status` là `ACTIVE` hoặc `HIDDEN`, kèm `reason` bắt buộc.
- Không cho khôi phục post đã `DELETED` trong MVP.
- Post `HIDDEN` không được xuất hiện ở API cộng đồng công khai.
- Tạo admin audit log.

### 8.6. Ẩn hoặc khôi phục review

#### `PATCH /api/v1/admin/reviews/:reviewId/status`

- Quyền: `ADMIN`.
- Request: `status` là `ACTIVE` hoặc `HIDDEN`, kèm `reason` bắt buộc.
- Không cho khôi phục review đã `DELETED` trong MVP.
- Review `HIDDEN` không được xuất hiện trong danh sách review hoặc review summary công khai.
- Tạo admin audit log.

### 8.7. Xóa comment vi phạm

#### `DELETE /api/v1/admin/comments/:commentId`

- Quyền: `ADMIN`.
- Request bắt buộc có `reason`.
- Xóa comment và cập nhật lại `commentCount` của post trong cùng transaction.
- Nếu comment cha bị xóa, áp dụng đúng quy tắc cascade hiện có đối với replies.
- Tạo admin audit log.

### 8.8. Xóa ảnh địa điểm vi phạm

Tái sử dụng `DELETE /api/v1/places/:googlePlaceId/photos/:photoId`.

- Backend đã cho phép chủ ảnh hoặc ADMIN xóa.
- Khi gọi từ admin UI phải yêu cầu nhập lý do.
- Cần bổ sung admin audit log cho nhánh xóa bởi ADMIN.

## 9. API quản lý địa điểm và closure report

### 9.1. Danh sách PlaceCache

#### `GET /api/v1/admin/places`

- Quyền: `ADMIN`.
- Query:
  - `page`, `limit`.
  - `search`: tên, địa chỉ hoặc `googlePlaceId`.
  - `businessStatus`, `cacheStatus`, `isCurated`.
  - `sort`: mặc định cập nhật gần nhất trước.
- Mỗi item gồm tên, địa chỉ, trạng thái hoạt động, cache status, `isCurated`, `lastUpdated` và số ảnh.

### 9.2. Chi tiết PlaceCache

#### `GET /api/v1/admin/places/:placeCacheId`

- Quyền: `ADMIN`.
- Response gồm:
  - Thông tin PlaceCache.
  - Danh sách ảnh và nguồn ảnh.
  - Review summary.
  - Số favorite và số lần xuất hiện trong trip.
  - Các closure report đang chờ.
- Không cần trả toàn bộ lịch trình hoặc dữ liệu riêng tư của user.

### 9.3. Bật hoặc tắt curated

#### `PATCH /api/v1/admin/places/:placeCacheId/curation`

- Quyền: `ADMIN`.
- Request: `isCurated` và `reason`.
- Chỉ thay đổi cờ `isCurated`, không sửa dữ liệu Google khác.
- Tạo admin audit log.

### 9.4. Force refresh từ Google

Tái sử dụng `POST /api/v1/places/:googlePlaceId/refresh`.

- Chỉ ADMIN được gọi.
- Không tạo endpoint admin trùng chức năng.
- Nếu admin chủ động gọi, bổ sung audit log gồm kết quả refresh.

### 9.5. User báo địa điểm đóng cửa

#### `POST /api/v1/places/:googlePlaceId/closure-reports`

- Quyền: user đã đăng nhập.
- Request:
  - `reason`: `CLOSED_TEMPORARILY` hoặc `CLOSED_PERMANENTLY`.
  - `comment`: tùy chọn.
- User chỉ được report khi thỏa ít nhất một điều kiện tin cậy:
  - Địa điểm có trong trip của user.
  - User đã review hoặc favorite địa điểm.
  - Hoặc tài khoản đã đủ số ngày tối thiểu được cấu hình.
- Một user không được gửi trùng cùng place và reason.
- Tạo report với trạng thái `PENDING`.
- Không tự động chuyển place sang `CLOSED_PERMANENTLY`.

### 9.6. Danh sách closure report

#### `GET /api/v1/admin/closure-reports`

- Quyền: `ADMIN`.
- Query: `page`, `limit`, `status`, `reason`, `search`, `from`, `to`.
- Danh sách nên gom theo place và hiển thị số report cho từng reason.
- Mặc định hiện report `PENDING` có số lượng cao nhất trước.

### 9.7. Chi tiết closure report

#### `GET /api/v1/admin/closure-reports/:reportId`

- Quyền: `ADMIN`.
- Response gồm place, trạng thái Google hiện tại, toàn bộ report liên quan, reporter hợp lệ và thời gian report.

### 9.8. Xử lý closure report

#### `PATCH /api/v1/admin/closure-reports/:reportId/resolve`

- Quyền: `ADMIN`.
- Request:
  - `decision`: `CLOSE_TEMPORARILY`, `CLOSE_PERMANENTLY` hoặc `DISMISS`.
  - `resolutionNote`: bắt buộc.
- `CLOSE_TEMPORARILY`: cập nhật place thành `CLOSED_TEMPORARILY`.
- `CLOSE_PERMANENTLY`: chỉ admin được quyết định và cập nhật place thành `CLOSED_PERMANENTLY`.
- `DISMISS`: giữ hoặc đưa place về trạng thái phù hợp với dữ liệu Google gần nhất.
- Cập nhật tất cả report `PENDING` liên quan, `resolvedAt`, admin xử lý và PlaceCache trong cùng transaction.
- Tạo admin audit log.

## 10. API đối soát thanh toán

### 10.1. Danh sách payment

#### `GET /api/v1/admin/payments`

- Quyền: `ADMIN`.
- Query:
  - `page`, `limit`.
  - `search`: transaction code, provider payment id, email hoặc user id.
  - `status`, `from`, `to`.
  - `sort`: mặc định mới nhất trước.
- Mỗi item gồm user, package, amount, status, transaction code, provider payment id, `createdAt`, `paidAt`, `expiresAt`.

### 10.2. Chi tiết payment

#### `GET /api/v1/admin/payments/:paymentId`

- Quyền: `ADMIN`.
- Response gồm:
  - Toàn bộ dữ liệu payment không nhạy cảm.
  - User và package.
  - TripQuotaLog liên quan.
  - Ghi chú lỗi hoặc thông tin provider.
  - Audit log của các lần admin chủ động sync.

### 10.3. Sync payment với payOS

#### `POST /api/v1/admin/payments/:paymentId/sync`

- Quyền: `ADMIN`.
- Request chỉ cần `reason`; không nhận status mong muốn từ client.
- Backend lấy trạng thái thật từ payOS.
- Nếu payOS trả `PAID`, dùng lại logic complete payment idempotent hiện có.
- Cập nhật payment, cộng credit và tạo `TripQuotaLog` trong cùng transaction.
- Nếu payment đã `SUCCESS` hoặc `REFUNDED`, không cộng credit lần nữa.
- Tạo admin audit log cho lần sync và kết quả nhận được.
- Không có API admin để tự đánh dấu payment thành `SUCCESS`.

## 11. API audit log

### `GET /api/v1/admin/audit-logs`

- Quyền: `ADMIN`.
- Query:
  - `page`, `limit`.
  - `adminId`, `action`, `targetType`, `targetId`.
  - `from`, `to`.
- Mỗi log gồm:
  - Admin thực hiện.
  - Action.
  - Target type và target id.
  - Reason.
  - Dữ liệu trước và sau thay đổi.
  - Thời gian thực hiện.
- Audit log chỉ đọc, không có API sửa hoặc xóa.

## 12. Các model hỗ trợ bắt buộc

Để các API trên hoạt động đúng cần bổ sung ba nhóm dữ liệu:

### `ContentReport`

- Reporter.
- Target type và target id.
- Reason và note.
- Trạng thái `PENDING`, `RESOLVED`, `DISMISSED`.
- Admin xử lý, resolution note và resolved time.
- Unique theo reporter, target type, target id và reason.

### `PlaceClosureReport`

- Reporter và PlaceCache.
- Reason `CLOSED_TEMPORARILY` hoặc `CLOSED_PERMANENTLY`.
- Comment.
- Trạng thái xử lý.
- Admin xử lý, resolution note và resolved time.
- Unique theo reporter, place và reason.

### `AdminAuditLog`

- Admin thực hiện.
- Action.
- Target type và target id.
- Reason.
- Before data và after data.
- Created time.

## 13. Mã lỗi và hành vi chung

| HTTP status | Khi sử dụng |
| --- | --- |
| `400` | Query, body hoặc chuyển trạng thái không hợp lệ |
| `401` | Thiếu token, token hết hạn hoặc tài khoản không còn active |
| `403` | Đúng token nhưng không có quyền ADMIN hoặc vi phạm quy tắc an toàn |
| `404` | Không tìm thấy target |
| `409` | Report trùng, trạng thái đã thay đổi hoặc thao tác xung đột |
| `422` | Không thể xử lý do ràng buộc nghiệp vụ như credit âm |

Mọi lỗi tiếp tục dùng format lỗi chung hiện tại của API.

## 14. Thứ tự triển khai

### Giai đoạn 1 — Nền tảng và user

- `GET /admin/me`.
- Admin route guard trên web.
- `AdminAuditLog`.
- Danh sách và chi tiết user.
- Khóa, mở khóa và điều chỉnh credit.
- Quota logs.

### Giai đoạn 2 — Moderation

- `ContentReport` và API user gửi report.
- Moderation queue.
- Xử lý report.
- Ẩn hoặc khôi phục post và review.
- Xóa comment và ảnh vi phạm.

### Giai đoạn 3 — Place

- Danh sách và chi tiết PlaceCache.
- Curation.
- `PlaceClosureReport`.
- Xử lý báo cáo đóng cửa.
- Tái sử dụng force refresh và xóa ảnh hiện có.

### Giai đoạn 4 — Payment và dashboard

- Danh sách và chi tiết payment.
- Admin sync payment.
- Dashboard tối giản dựa trên dữ liệu thật từ các module đã hoàn thành.

## 15. Những thứ không làm trong MVP

- Admin trên mobile.
- Biểu đồ hoặc analytics nâng cao.
- CMS banner và nội dung marketing.
- Notification hàng loạt.
- Voucher, coupon và khuyến mãi.
- Refund tự động.
- CRUD gói giá.
- Export Excel hoặc CSV.
- Live chat chăm sóc khách hàng.
- Quản lý toàn bộ trip của user.
- Admin sửa lịch trình hoặc chạy lại AI thay user.
- Trình chỉnh prompt AI.
- Giao diện quản lý role và permission.
- Giả danh user.
- Hard delete user.

## 16. Tiêu chí hoàn thành

- USER không truy cập được trang hoặc API admin.
- Admin web xác nhận quyền qua `GET /admin/me`.
- Khóa user làm mất hiệu lực access token và refresh token hiện tại.
- Mọi thay đổi credit có cả `TripQuotaLog` và `AdminAuditLog`.
- Admin xử lý được report của post, comment, review và place photo.
- Nội dung `HIDDEN` không xuất hiện trong API công khai.
- Admin xử lý được closure report và không có luồng tự động đóng vĩnh viễn.
- Admin đối soát được payment nhưng không thể tự đánh dấu payment thành công.
- Mọi thao tác nhạy cảm có reason, transaction phù hợp và audit log.
- Tất cả danh sách lớn có pagination và filter phía backend.
- Không phát sinh tính năng ngoài phạm vi MVP đã nêu.
