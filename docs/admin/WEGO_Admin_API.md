## 1. Xác thực và Dashboard

| Method | Endpoint           | Chức năng                                                         |
| ------ | ------------------ | ----------------------------------------------------------------- |
| `GET`  | `/admin/me`        | Kiểm tra token và lấy thông tin admin hiện tại                    |
| `GET`  | `/admin/dashboard` | Số report đang chờ, payment pending, trip lỗi 24 giờ, user bị ban |

Response `/admin/me`:

```
{
  id: number;
  fullName: string;
  email: string;
  role: 'ADMIN';
  status: string;
}
```

Response `/admin/dashboard`:

```
{
  pendingContentReports: number;
  pendingClosureReports: number;
  pendingPayments: number;
  failedTripsLast24Hours: number;
  bannedUsers: number;
}
```

Luồng frontend nên thực hiện:

1. Login bằng `POST /api/v1/auth/login`.
2. Lưu `accessToken` và `refreshToken`.
3. Gọi `GET /api/v1/admin/me`.
4. Nếu `403`, chuyển sang trang không có quyền.
5. Nếu `401`, refresh token rồi retry tối đa một lần.

---

## 2. Quản lý người dùng

| Method  | Endpoint                                  | Query/Body                                             |
| ------- | ----------------------------------------- | ------------------------------------------------------ |
| `GET`   | `/admin/users`                            | `page`, `limit`, `search`, `status`, `role`, `sort`    |
| `GET`   | `/admin/users/:userId`                    | Chi tiết user, thống kê, payment và quota log gần nhất |
| `PATCH` | `/admin/users/:userId/status`             | `{ status, reason }`                                   |
| `POST`  | `/admin/users/:userId/credit-adjustments` | `{ changeTrips, reason }`                              |
| `GET`   | `/admin/users/:userId/quota-logs`         | `page`, `limit`, `action`, `from`, `to`                |

### Filter danh sách user

```
status?: 'ACTIVE' | 'BANNED' | 'DELETED';
role?: 'ADMIN' | 'MODERATOR' | 'USER';
sort?: 'newest' | 'oldest' | 'name_asc' | 'name_desc';
```

`search` tìm theo email hoặc họ tên.

### Khóa/mở tài khoản

```
PATCH /api/v1/admin/users/123/status
```

```
{
  "status": "BANNED",
  "reason": "Vi phạm điều khoản sử dụng"
}
```

`status` chỉ nhận:

```
'ACTIVE' | 'BANNED'
```

### Điều chỉnh credit

```
POST /api/v1/admin/users/123/credit-adjustments
```

```
{
  "changeTrips": 5,
  "reason": "Cộng bù credit cho khách hàng"
}
```

- Số dương: cộng credit.
- Số âm: trừ credit.
- Không được bằng `0`.
- Không cho phép credit sau điều chỉnh nhỏ hơn `0`.

Response:

```
{
  beforeTrips: number;
  changeTrips: number;
  afterTrips: number;
  quotaLog: object;
}
```

Quota action:

```
type QuotaAction =
  | 'PURCHASE_TRIP_PACKAGE'
  | 'GENERATE_TRIP'
  | 'REGENERATE_TRIP'
  | 'REFUND'
  | 'ADMIN_ADJUST';
```

---

## 3. Kiểm duyệt nội dung

| Method   | Endpoint                                   | Chức năng                                           |
| -------- | ------------------------------------------ | --------------------------------------------------- |
| `GET`    | `/admin/content-reports`                   | Danh sách report, được nhóm theo nội dung bị report |
| `GET`    | `/admin/content-reports/:reportId`         | Chi tiết report và lịch sử kiểm duyệt               |
| `PATCH`  | `/admin/content-reports/:reportId/resolve` | Xử lý report                                        |
| `PATCH`  | `/admin/community/posts/:postId/status`    | Ẩn hoặc khôi phục bài viết                          |
| `PATCH`  | `/admin/reviews/:reviewId/status`          | Ẩn hoặc khôi phục review                            |
| `DELETE` | `/admin/comments/:commentId`               | Xóa comment, trả về `204 No Content`                |

### Filter content report

```
{
  page?: number;                  // default 1
  limit?: number;                 // default 20, max 100
  status?: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  targetType?: 'POST' | 'COMMENT' | 'REVIEW' | 'PLACE_PHOTO';
  reason?: 'SPAM' | 'HARASSMENT' | 'INAPPROPRIATE'
         | 'MISINFORMATION' | 'COPYRIGHT' | 'OTHER';
  from?: string;                  // ISO datetime
  to?: string;                    // ISO datetime
  sort?: 'most_reported' | 'newest' | 'oldest';
}
```

Mỗi item danh sách chứa:

```
{
  targetType: string;
  targetId: number;
  target: object;
  reportCount: number;
  reasons: object;
  latestReport: object;
  latestReportedAt: string;
}
```

### Xử lý report

```
PATCH /api/v1/admin/content-reports/10/resolve
```

```
{
  "decision": "RESOLVED",
  "moderationAction": "HIDE",
  "resolutionNote": "Nội dung vi phạm tiêu chuẩn cộng đồng"
}
```

Giá trị:

```
decision: 'RESOLVED' | 'DISMISSED';
moderationAction: 'HIDE' | 'DELETE' | 'NONE';
```

Quy tắc:

- `POST`, `REVIEW`: dùng `HIDE` hoặc `NONE`.
- `COMMENT`, `PLACE_PHOTO`: dùng `DELETE` hoặc `NONE`.
- Nếu `decision = DISMISSED`, action bắt buộc là `NONE`.

### Ẩn/khôi phục post hoặc review

```
{
  "status": "HIDDEN",
  "reason": "Nội dung không phù hợp"
}
```

Status:

```
'ACTIVE' | 'HIDDEN'
```

### Xóa comment

```
DELETE /api/v1/admin/comments/10
Content-Type: application/json
```

```
{
  "reason": "Bình luận quấy rối người dùng khác"
}
```

---

## 4. Quản lý địa điểm

| Method  | Endpoint                                   | Chức năng                                     |
| ------- | ------------------------------------------ | --------------------------------------------- |
| `GET`   | `/admin/places`                            | Danh sách địa điểm đã cache                   |
| `GET`   | `/admin/places/:placeCacheId`              | Chi tiết địa điểm                             |
| `PATCH` | `/admin/places/:placeCacheId/curation`     | Đánh dấu/bỏ đánh dấu địa điểm được tuyển chọn |
| `GET`   | `/admin/closure-reports`                   | Danh sách báo cáo địa điểm đóng cửa           |
| `GET`   | `/admin/closure-reports/:reportId`         | Chi tiết closure report                       |
| `PATCH` | `/admin/closure-reports/:reportId/resolve` | Xử lý closure report                          |

### Filter địa điểm

```
{
  page?: number;
  limit?: number; // max 100
  search?: string; // name, address hoặc Google Place ID
  businessStatus?:
    | 'OPERATIONAL'
    | 'CLOSED_TEMPORARILY'
    | 'CLOSED_PERMANENTLY';
  cacheStatus?: 'VALID' | 'EXPIRED';
  isCurated?: boolean;
  sort?: 'updated_desc' | 'updated_asc' | 'newest' | 'name';
}
```

### Curation

```
PATCH /api/v1/admin/places/25/curation
```

```
{
  "isCurated": true,
  "reason": "Địa điểm nổi bật trong khu vực"
}
```

### Filter closure report

```
{
  page?: number;
  limit?: number;
  status?: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  reason?: 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY';
  search?: string;
  from?: string;
  to?: string;
  sort?: 'most_reported' | 'newest' | 'oldest';
}
```

### Xử lý closure report

```
{
  "decision": "CLOSE_TEMPORARILY",
  "resolutionNote": "Đã xác minh địa điểm đang tạm đóng cửa"
}
```

Decision:

```
'CLOSE_TEMPORARILY' | 'CLOSE_PERMANENTLY' | 'DISMISS'
```

---

## 5. Quản lý thanh toán

| Method | Endpoint                          | Chức năng                                     |
| ------ | --------------------------------- | --------------------------------------------- |
| `GET`  | `/admin/payments`                 | Danh sách giao dịch                           |
| `GET`  | `/admin/payments/:paymentId`      | Chi tiết giao dịch, quota log và audit log    |
| `POST` | `/admin/payments/:paymentId/sync` | Đồng bộ trạng thái trực tiếp với nhà cung cấp |

### Filter thanh toán

```
{
  page?: number;
  limit?: number;
  search?: string; // transactionCode, providerPaymentId, email hoặc userId
  status?:
    | 'PENDING'
    | 'SUCCESS'
    | 'FAILED'
    | 'CANCELLED'
    | 'EXPIRED'
    | 'REFUNDED';
  from?: string;
  to?: string;
  sort?: 'newest' | 'oldest';
}
```

### Đồng bộ giao dịch

```
POST /api/v1/admin/payments/15/sync
```

```
{
  "reason": "Khách hàng phản ánh đã thanh toán nhưng chưa được cộng lượt"
}
```

Frontend **không gửi status**. Backend lấy trạng thái thật từ provider, cập nhật payment và cộng quota theo transaction.

---

## 6. Audit log

| Method | Endpoint            | Query                                                                        |
| ------ | ------------------- | ---------------------------------------------------------------------------- |
| `GET`  | `/admin/audit-logs` | `page`, `limit`, `adminId`, `action`, `targetType`, `targetId`, `from`, `to` |

Response item:

```
{
  id: number;
  action: string;
  targetType: string;
  targetId: number | null;
  reason: string;
  beforeData: unknown;
  afterData: unknown;
  createdAt: string;
  admin: {
    id: number;
    fullName: string;
    email: string;
  };
}
```

Các action hiện đang ghi nhận:

```
'USER_STATUS_CHANGED'
'USER_CREDIT_ADJUSTED'
'CONTENT_REPORTS_RESOLVED'
'COMMUNITY_POST_STATUS_CHANGED'
'PLACE_REVIEW_STATUS_CHANGED'
'COMMENT_DELETED'
'PLACE_PHOTO_DELETED'
'PLACE_CURATION_CHANGED'
'PLACE_CLOSURE_REPORTS_RESOLVED'
'PLACE_FORCE_REFRESHED'
'PAYMENT_SYNCED'
```

---

## 7. API liên quan Admin nhưng nằm ngoài `/admin`

| Method   | Endpoint                                        | Quyền/chức năng                   |
| -------- | ----------------------------------------------- | --------------------------------- |
| `POST`   | `/api/v1/places/discovery/refresh`              | Admin refresh danh sách discovery |
| `POST`   | `/api/v1/places/:googlePlaceId/refresh`         | Admin ép refresh địa điểm         |
| `DELETE` | `/api/v1/places/:googlePlaceId/photos/:photoId` | Owner ảnh hoặc Admin xóa ảnh      |
| `POST`   | `/api/v1/content-reports`                       | User gửi report nội dung          |
| `POST`   | `/api/v1/places/:googlePlaceId/closure-reports` | User báo địa điểm đóng cửa        |

Force refresh body:

```
{
  "reason": "Thông tin địa điểm đã lỗi thời"
}
```

Admin xóa ảnh phải gửi body:

```
{
  "reason": "Ảnh vi phạm hoặc không liên quan"
}
```

Không nên đưa các API `places/seed` và `places/cleanup` lên giao diện admin.

---

## Contract chung cho frontend

Response phân trang:

```
interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
```

Response lỗi:

```
interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
  path: string;
  timestamp: string;
}
```

Lưu ý:

- Ngày giờ dùng ISO 8601.
- `limit` tối đa `100`.
- Các trường `reason` và `resolutionNote` bắt buộc, tối đa `1000` ký tự.
- Body có field không khai báo sẽ nhận `400 Bad Request`.
- Tiền được trả về dưới dạng `number`, đơn vị VND.
- Các thao tác thành công nhưng không có response body, như xóa comment, trả về `204`.
- Việc ẩn nút trên frontend chỉ phục vụ UX; quyền vẫn được backend kiểm tra.

Source chính: [admin controllers (line 43)]\(C:/dongnnp/study-work/code/wego-platform/api/src/modules/admin/admin.controller.ts:43) và [Swagger bootstrap (line 37)]\(C:/dongnnp/study-work/code/wego-platform/api/src/main.ts:37).

Trạng thái kiểm thử gần nhất: **39 test suites, 259 tests đều pass**.