# 📋 Tài liệu yêu cầu API – WEGO Platform (Mobile)

> Phân tích từ toàn bộ màn hình trong `mobile/src/app/` và `lib/api-client.ts`.  
> Base URL: `EXPO_PUBLIC_API_URL` (default `http://localhost:3000`)  
> Tất cả route nghiệp vụ nằm dưới **`/api/v1/`**.  
> Header mặc định: `Content-Type: application/json` (và `Authorization: Bearer <token>` khi cần xác thực).
>
> **Quy ước đặt tên field:** Theo đúng `schema.prisma` – tất cả field JSON đều dùng **camelCase** khớp 1-1 với tên field trong Prisma model. `id` là **Int** (số nguyên tự tăng), không phải uuid.

---

## 1. 🔐 Authentication

### 1.1 Đăng nhập

```
POST /api/v1/auth/login
```

**Request body**
```json
{
  "email": "user@example.com",
  "password": "string"
}
```

**Response 200**
```json
{
  "accessToken": "JWT string",
  "refreshToken": "string",
  "user": {
    "id": 1,
    "fullName": "string",
    "email": "string",
    "avatarUrl": "string | null",
    "isVerified": true,
    "status": "ACTIVE",
    "remainingTrips": 0
  }
}
```

---

### 1.2 Đăng ký

```
POST /api/v1/auth/register
```

**Request body**
```json
{
  "fullName": "string",
  "email": "user@example.com",
  "password": "string"
}
```

**Response 201** – trả về cùng schema như login.

---

### 1.3 Refresh Token

```
POST /api/v1/auth/refresh
```

**Request body**
```json
{
  "refreshToken": "string"
}
```

**Response 200**
```json
{
  "accessToken": "JWT string",
  "refreshToken": "string"
}
```

---

### 1.4 Quên mật khẩu – Gửi OTP

```
POST /api/v1/auth/forgot-password
```

**Request body**
```json
{ "email": "user@example.com" }
```

**Response 200**
```json
{ "message": "OTP đã được gửi về email." }
```

---

### 1.5 Xác minh OTP

```
POST /api/v1/auth/verify-otp
```

**Request body**
```json
{
  "email": "user@example.com",
  "otp": "123456"
}
```

**Response 200**
```json
{ "resetToken": "short-lived JWT for password reset" }
```

---

### 1.6 Đặt lại mật khẩu

```
POST /api/v1/auth/reset-password
```

**Request body**
```json
{
  "resetToken": "string",
  "newPassword": "string"
}
```

**Response 200**
```json
{ "message": "Mật khẩu đã được cập nhật." }
```

---

## 2. 👤 User / Profile

### 2.1 Lấy thông tin cá nhân

```
GET /api/v1/users/me
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "id": 1,
  "fullName": "string",
  "email": "string",
  "avatarUrl": "string | null",
  "phoneNumber": "string | null",
  "dateOfBirth": "ISO8601 | null",
  "gender": "MALE | FEMALE | OTHER | null",
  "remainingTrips": 3,
  "isVerified": true,
  "status": "ACTIVE",
  "createdAt": "ISO8601",
  "stats": {
    "tripsCount": 12,
    "reviewsCount": 45,
    "favoritesCount": 128
  }
}
```

> **Lưu ý:** `gender` thuộc enum `Gender` (MALE | FEMALE | OTHER). `status` thuộc enum `UserStatus` (ACTIVE | BANNED | DELETED).

---

### 2.2 Cập nhật thông tin cá nhân

```
PATCH /api/v1/users/me
Authorization: Bearer <token>
```

**Request body** (tất cả optional)
```json
{
  "fullName": "string",
  "avatarUrl": "string",
  "phoneNumber": "string",
  "dateOfBirth": "ISO8601",
  "gender": "MALE | FEMALE | OTHER"
}
```

**Response 200** – trả về User object đã cập nhật (same as GET /users/me).

---

### 2.3 Upload ảnh

```
POST /api/v1/upload
Authorization: Bearer <token>
Content-Type: multipart/form-data
```

**Response 200**
```json
{ "url": "https://cloudinary.../photo.jpg" }
```

---

## 3. 🗺️ Places (Địa điểm – PlaceCache)

> **Lưu ý:** Không có model riêng cho nhà hàng. Tất cả địa điểm (café, nhà hàng, khu du lịch…) đều lưu trong `PlaceCache`. Không dùng endpoint `/restaurants`.

### 3.1 Lấy danh sách địa điểm

```
GET /api/v1/places
```

**Query params**
| Param | Type | Mô tả |
|---|---|---|
| `categoryId` | number? | ID của Category |
| `isCurated` | boolean? | Chỉ lấy địa điểm admin seed |
| `limit` | number? | Mặc định 10 |
| `offset` | number? | Phân trang |

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "googlePlaceId": "ChIJ...",
      "name": "Vịnh Hạ Long",
      "formattedAddress": "Quảng Ninh, Việt Nam",
      "description": "string | null",
      "latitude": 20.9101,
      "longitude": 107.1839,
      "googleRating": 4.9,
      "googleReviewCount": 2000,
      "priceLevel": 2,
      "businessStatus": "OPERATIONAL",
      "categoryId": 3,
      "isCurated": true,
      "primaryPhoto": {
        "id": 1,
        "url": "string",
        "isPrimary": true
      },
      "tags": ["Tàu thuyền", "Kayak"]
    }
  ],
  "total": 100,
  "limit": 10,
  "offset": 0
}
```

---

### 3.2 Tìm kiếm địa điểm

```
GET /api/v1/places/search
```

**Query params**
| Param | Type | Mô tả |
|---|---|---|
| `q` | string | Từ khóa tìm kiếm |
| `categoryId` | number? | Lọc theo category |
| `minRating` | number? | Rating tối thiểu (1-5) |
| `maxPriceLevel` | number? | Mức giá tối đa (0-4) |
| `businessStatus` | string? | `OPERATIONAL \| CLOSED_TEMPORARILY` |
| `sort` | string? | `rating \| newest \| relevant` |
| `limit` | number? | Mặc định 20 |
| `offset` | number? | Phân trang |

**Response 200** – same as GET /api/v1/places

---

### 3.3 Chi tiết địa điểm

```
GET /api/v1/places/:id
Authorization: Bearer <token> (optional – để biết isFavorited)
```

**Response 200**
```json
{
  "id": 1,
  "googlePlaceId": "ChIJ...",
  "name": "Vịnh Hạ Long",
  "description": "string | null",
  "formattedAddress": "Quảng Ninh, Việt Nam",
  "latitude": 20.9101,
  "longitude": 107.1839,
  "googleRating": 4.9,
  "googleReviewCount": 2000,
  "priceLevel": 2,
  "website": "string | null",
  "phoneNumber": "string | null",
  "openingHours": "string | null",
  "businessStatus": "OPERATIONAL",
  "googleMapsUri": "string | null",
  "categoryId": 3,
  "isCurated": true,
  "photos": [
    {
      "id": 1,
      "url": "string",
      "isPrimary": true,
      "isIllustrative": false,
      "source": "USER_UPLOAD | SEED_WIKIMEDIA | SEED_UNSPLASH | OWNER_UPLOAD"
    }
  ],
  "tags": [
    { "id": 1, "name": "Kayak" }
  ],
  "isFavorited": false
}
```

---

### 3.4 Lưu / bỏ lưu địa điểm (Favorite)

```
POST   /api/v1/places/:id/favorite
DELETE /api/v1/places/:id/favorite
Authorization: Bearer <token>
```

> Tương ứng với model `Favorite` trong schema (`userId` + `placeCacheId`).

**Response 200**
```json
{ "isFavorited": true }
```

---

### 3.5 Danh sách địa điểm đã lưu

```
GET /api/v1/users/me/favorites
Authorization: Bearer <token>
```

**Query params**: `limit`, `offset`

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "createdAt": "ISO8601",
      "place": { }
    }
  ],
  "total": 128
}
```

---

### 3.6 Danh sách danh mục (Category)

```
GET /api/v1/categories
```

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "name": "Ẩm thực",
      "description": "string | null",
      "icon": "string | null"
    }
  ]
}
```

---

## 4. ⭐ Reviews (PlaceReview)

### 4.1 Danh sách đánh giá của địa điểm

```
GET /api/v1/places/:placeId/reviews
```

**Query params**: `limit` (default 10), `offset`

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "userId": 1,
      "placeCacheId": 1,
      "rating": 4.5,
      "comment": "string | null",
      "status": "ACTIVE",
      "createdAt": "ISO8601",
      "updatedAt": "ISO8601",
      "user": {
        "id": 1,
        "fullName": "string",
        "avatarUrl": "string | null"
      },
      "photos": [
        {
          "id": 1,
          "url": "string",
          "isPrimary": false
        }
      ]
    }
  ],
  "avgRating": 4.8,
  "totalCount": 124,
  "limit": 10,
  "offset": 0
}
```

> **Lưu ý:** `rating` kiểu `Decimal(2,1)`. Mỗi user chỉ review được 1 lần mỗi địa điểm (`@@unique([userId, placeCacheId])`). `status` enum: `ACTIVE | HIDDEN | DELETED`.

---

### 4.2 Gửi đánh giá mới

```
POST /api/v1/places/:placeId/reviews
Authorization: Bearer <token>
```

**Request body**
```json
{
  "rating": 4.5,
  "comment": "string | null",
  "photoUrls": ["url1", "url2"]
}
```

**Response 201**
```json
{
  "id": 1,
  "placeCacheId": 1,
  "userId": 1,
  "rating": 4.5,
  "comment": "string | null",
  "status": "ACTIVE",
  "createdAt": "ISO8601"
}
```

---

### 4.3 Cập nhật đánh giá

```
PATCH /api/v1/places/:placeId/reviews/:reviewId
Authorization: Bearer <token>
```

**Request body** (tất cả optional)
```json
{
  "rating": 5.0,
  "comment": "string",
  "photoUrls": ["url1"]
}
```

---

### 4.4 Xóa đánh giá

```
DELETE /api/v1/places/:placeId/reviews/:reviewId
Authorization: Bearer <token>
```

---

## 5. 🤖 AI / Conversation & Message

> **Lưu ý:** Schema dùng `Conversation` (không phải `session`). `MessageSender` enum: `USER | AI`. `MessageType` enum: `TEXT | TRIP | PLACE | SYSTEM`. `ConversationStatus` enum: `ACTIVE | CLOSED`.

### 5.1 Tạo cuộc hội thoại mới

```
POST /api/v1/conversations
Authorization: Bearer <token>
```

**Request body**
```json
{
  "tripId": 1,
  "title": "string | null"
}
```

**Response 201**
```json
{
  "id": 1,
  "userId": 1,
  "tripId": 1,
  "title": "string | null",
  "status": "ACTIVE",
  "createdAt": "ISO8601",
  "updatedAt": "ISO8601"
}
```

---

### 5.2 Lịch sử các cuộc hội thoại (Chat History)

```
GET /api/v1/conversations
Authorization: Bearer <token>
```

**Query params**: `status` (`ACTIVE | CLOSED`), `limit`, `offset`

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "userId": 1,
      "tripId": 1,
      "title": "Quán ăn Đà Lạt",
      "status": "ACTIVE",
      "lastMessageAt": "ISO8601",
      "createdAt": "ISO8601",
      "updatedAt": "ISO8601"
    }
  ],
  "total": 20
}
```

---

### 5.3 Gửi tin nhắn tới AI

```
POST /api/v1/conversations/:conversationId/messages
Authorization: Bearer <token>
```

**Request body**
```json
{
  "content": "Gợi ý quán ăn ngon ở Đà Lạt",
  "messageType": "TEXT"
}
```

**Response 200**
```json
{
  "userMessage": {
    "id": 1,
    "conversationId": 1,
    "sender": "USER",
    "messageType": "TEXT",
    "content": "Gợi ý quán ăn ngon ở Đà Lạt",
    "createdAt": "ISO8601"
  },
  "aiMessage": {
    "id": 2,
    "conversationId": 1,
    "sender": "AI",
    "messageType": "PLACE",
    "content": "string",
    "inputTokens": 120,
    "outputTokens": 350,
    "model": "gemini-2.0-flash",
    "responseTime": 1200,
    "createdAt": "ISO8601"
  },
  "cards": [
    {
      "id": 1,
      "name": "string",
      "formattedAddress": "string",
      "googleRating": 4.9,
      "primaryPhotoUrl": "string | null"
    }
  ]
}
```

---

### 5.4 Lấy messages của một cuộc hội thoại

```
GET /api/v1/conversations/:conversationId/messages
Authorization: Bearer <token>
```

**Query params**: `limit` (default 20), `offset`

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "conversationId": 1,
      "sender": "USER | AI",
      "messageType": "TEXT | TRIP | PLACE | SYSTEM",
      "content": "string",
      "inputTokens": null,
      "outputTokens": null,
      "model": null,
      "responseTime": null,
      "createdAt": "ISO8601"
    }
  ],
  "total": 40
}
```

---

## 6. ✈️ Trip Plans (Kế hoạch chuyến đi)

> **Lưu ý:** `Trip.title` (không phải `name`). `Trip.numberOfPeople` (không phải `peopleCount`). `visibility` enum: `PRIVATE | PUBLIC`. `status` enum: `DRAFT | PLANNING | COMPLETED | CANCELLED`.

### 6.1 Tạo kế hoạch mới (AI generate)

```
POST /api/v1/trips
Authorization: Bearer <token>
```

**Request body**
```json
{
  "title": "Hành trình khám phá Đà Lạt - Ninh Thuận",
  "description": "string | null",
  "startDate": "2027-05-15T00:00:00.000Z",
  "endDate": "2027-05-20T00:00:00.000Z",
  "numberOfPeople": 2,
  "estimatedBudget": 10000000,
  "visibility": "PRIVATE",
  "placeIds": [1, 2, 3],
  "preferences": ["sightseeing", "dining", "relax"]
}
```

> **Lưu ý:** `estimatedBudget` là `Decimal(12,2)` – đơn vị VNĐ. Sau khi tạo, BE gọi AI để generate lịch trình → trả về `id` ngay (202 Accepted).

**Response 202**
```json
{
  "id": 1,
  "status": "DRAFT",
  "title": "Hành trình khám phá Đà Lạt - Ninh Thuận"
}
```

---

### 6.2 Polling / Lấy trạng thái AI generating

```
GET /api/v1/trips/:id/status
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "id": 1,
  "status": "DRAFT | PLANNING | COMPLETED | CANCELLED",
  "progressPercent": 60
}
```

---

### 6.3 Lấy proposal (lịch trình AI đề xuất)

```
GET /api/v1/trips/:id/proposal
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "id": 1,
  "title": "Hành trình Đà Lạt",
  "startDate": "ISO8601 | null",
  "endDate": "ISO8601 | null",
  "estimatedCost": 1200000,
  "days": [
    {
      "id": 1,
      "tripId": 1,
      "dayNumber": 1,
      "title": "Khám phá thung lũng",
      "date": "ISO8601 | null",
      "estimatedCost": 400000,
      "note": "string | null",
      "places": [
        {
          "id": 1,
          "tripDayId": 1,
          "placeCacheId": 1,
          "orderIndex": 1,
          "arrivalTime": "ISO8601 | null",
          "leaveTime": "ISO8601 | null",
          "duration": 60,
          "estimatedCost": 150000,
          "transportation": "car | null",
          "note": "string | null",
          "place": {
            "id": 1,
            "name": "Cà phê sáng ngắm mây",
            "formattedAddress": "string",
            "googleRating": 4.5,
            "primaryPhotoUrl": "string | null"
          }
        }
      ]
    }
  ],
  "costBreakdown": [
    { "category": "food", "label": "Ẩm thực", "amount": 450000 },
    { "category": "transport", "label": "Di chuyển", "amount": 350000 },
    { "category": "accommodation", "label": "Lưu trú", "amount": 400000 }
  ]
}
```

---

### 6.4 Xác nhận kế hoạch

```
POST /api/v1/trips/:id/confirm
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "id": 1,
  "status": "PLANNING",
  "title": "string",
  "startDate": "ISO8601 | null",
  "endDate": "ISO8601 | null"
}
```

---

### 6.5 Lấy chi tiết kế hoạch

```
GET /api/v1/trips/:id
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "id": 1,
  "userId": 1,
  "title": "Đà Lạt Tour",
  "description": "string | null",
  "startDate": "ISO8601 | null",
  "endDate": "ISO8601 | null",
  "numberOfPeople": 2,
  "estimatedBudget": 10000000,
  "estimatedCost": 1200000,
  "visibility": "PRIVATE",
  "status": "PLANNING",
  "freeAIEditLimit": 3,
  "usedAIEditCount": 1,
  "createdAt": "ISO8601",
  "updatedAt": "ISO8601",
  "members": [
    {
      "id": 1,
      "tripId": 1,
      "userId": 1,
      "status": "ACTIVE",
      "joinedAt": "ISO8601",
      "user": {
        "id": 1,
        "fullName": "string",
        "avatarUrl": "string | null"
      }
    }
  ],
  "days": []
}
```

---

### 6.6 Chỉnh sửa kế hoạch bằng AI

```
POST /api/v1/trips/:id/ai-edit
Authorization: Bearer <token>
```

**Request body**
```json
{
  "message": "Đổi quán ăn trưa thành nhà hàng view đẹp hơn",
  "conversationId": 1
}
```

> Tương ứng với `AIAction.EDIT_TRIP`. Hệ thống kiểm tra `freeAIEditLimit` và `usedAIEditCount`.

**Response 200**
```json
{
  "conversationId": 1,
  "aiMessageId": 10,
  "reply": "string",
  "quickUpdates": ["string"],
  "tip": "string | null",
  "hasConfirmAction": true,
  "remainingFreeEdits": 2
}
```

---

### 6.7 Áp dụng chỉnh sửa AI vào lịch trình

```
PATCH /api/v1/trips/:id/apply-ai-edit
Authorization: Bearer <token>
```

**Response 200** – trả về Trip object đã cập nhật (same as GET /trips/:id).

---

### 6.8 Thêm TripPlace (thủ công)

```
POST /api/v1/trips/:tripId/days/:tripDayId/places
Authorization: Bearer <token>
```

**Request body**
```json
{
  "placeCacheId": 1,
  "orderIndex": 3,
  "arrivalTime": "ISO8601 | null",
  "leaveTime": "ISO8601 | null",
  "duration": 90,
  "estimatedCost": 200000,
  "transportation": "car",
  "note": "string | null"
}
```

**Response 201** – TripPlace object.

---

### 6.9 Mời thành viên (TripInvite)

```
POST /api/v1/trips/:id/invites
Authorization: Bearer <token>
```

**Request body**
```json
{
  "email": "friend@example.com"
}
```

**Response 201**
```json
{
  "id": 1,
  "tripId": 1,
  "inviterId": 1,
  "email": "friend@example.com",
  "token": "string",
  "status": "PENDING",
  "expiredAt": "ISO8601",
  "createdAt": "ISO8601"
}
```

---

### 6.10 Chấp nhận / từ chối lời mời

```
PATCH /api/v1/trips/invites/:token
```

**Request body**
```json
{
  "action": "ACCEPTED | REJECTED"
}
```

**Response 200**
```json
{
  "status": "ACCEPTED | REJECTED",
  "tripId": 1
}
```

---

### 6.11 Danh sách kế hoạch của tôi

```
GET /api/v1/trips
Authorization: Bearer <token>
```

**Query params**
| Param | Type | Mô tả |
|---|---|---|
| `status` | string? | `DRAFT \| PLANNING \| COMPLETED \| CANCELLED` |
| `visibility` | string? | `PRIVATE \| PUBLIC` |
| `limit` | number? | Mặc định 10 |
| `offset` | number? | Phân trang |

**Response 200**
```json
{
  "data": [],
  "total": 12
}
```

---

### 6.12 Gợi ý địa điểm cho chuyến đi (TripSuggestion)

```
POST /api/v1/trips/:id/suggestions
Authorization: Bearer <token>
```

**Request body**
```json
{
  "placeCacheId": 5,
  "comment": "Quán này view đẹp lắm"
}
```

**Response 201**
```json
{
  "id": 1,
  "tripId": 1,
  "placeCacheId": 5,
  "userId": 1,
  "comment": "string | null",
  "status": "PENDING",
  "createdAt": "ISO8601"
}
```

---

### 6.13 Phản hồi gợi ý địa điểm

```
PATCH /api/v1/trips/:tripId/suggestions/:suggestionId
Authorization: Bearer <token>
```

**Request body**
```json
{
  "status": "ACCEPTED | REJECTED"
}
```

---

## 7. 🌍 Community (CommunityPost)

> **Lưu ý:** Schema dùng model `CommunityPost` (không phải "CommunityPlan"). `visibility` enum: `PUBLIC | PRIVATE`. `status` enum: `ACTIVE | HIDDEN | DELETED`.

### 7.1 Danh sách bài đăng cộng đồng

```
GET /api/v1/community/posts
```

**Query params**
| Param | Type | Mô tả |
|---|---|---|
| `sort` | string? | `popular \| newest` |
| `userId` | number? | Lọc theo tác giả |
| `tripId` | number? | Lọc theo chuyến đi |
| `limit` | number? | Mặc định 10 |
| `offset` | number? | Phân trang |

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "userId": 1,
      "tripId": 1,
      "title": "Đà Lạt Tour",
      "content": "string",
      "coverImage": "string | null",
      "visibility": "PUBLIC",
      "status": "ACTIVE",
      "likeCount": 1200,
      "commentCount": 45,
      "createdAt": "ISO8601",
      "updatedAt": "ISO8601",
      "user": {
        "id": 1,
        "fullName": "string",
        "avatarUrl": "string | null"
      },
      "isLiked": false
    }
  ],
  "total": 50
}
```

---

### 7.2 Chi tiết bài đăng cộng đồng

```
GET /api/v1/community/posts/:id
Authorization: Bearer <token> (optional)
```

**Response 200**
```json
{
  "id": 1,
  "userId": 1,
  "tripId": 1,
  "title": "Đà Lạt Tour",
  "content": "string",
  "coverImage": "string | null",
  "visibility": "PUBLIC",
  "status": "ACTIVE",
  "likeCount": 1200,
  "commentCount": 45,
  "createdAt": "ISO8601",
  "updatedAt": "ISO8601",
  "user": {
    "id": 1,
    "fullName": "string",
    "avatarUrl": "string | null"
  },
  "trip": {
    "id": 1,
    "title": "string",
    "startDate": "ISO8601 | null",
    "endDate": "ISO8601 | null",
    "days": []
  },
  "isLiked": false
}
```

---

### 7.3 Tạo bài đăng

```
POST /api/v1/community/posts
Authorization: Bearer <token>
```

**Request body**
```json
{
  "tripId": 1,
  "title": "string | null",
  "content": "string",
  "coverImage": "string | null",
  "visibility": "PUBLIC | PRIVATE"
}
```

**Response 201** – CommunityPost object.

---

### 7.4 Cập nhật bài đăng

```
PATCH /api/v1/community/posts/:id
Authorization: Bearer <token>
```

**Request body** (tất cả optional)
```json
{
  "title": "string",
  "content": "string",
  "coverImage": "string",
  "visibility": "PUBLIC | PRIVATE"
}
```

---

### 7.5 Xóa bài đăng

```
DELETE /api/v1/community/posts/:id
Authorization: Bearer <token>
```

---

### 7.6 Like / bỏ like bài đăng

```
POST   /api/v1/community/posts/:id/likes
DELETE /api/v1/community/posts/:id/likes
Authorization: Bearer <token>
```

> Tương ứng với model `Like` (`postId` + `userId`, unique).

**Response 200**
```json
{
  "isLiked": true,
  "likeCount": 1201
}
```

---

### 7.7 Danh sách comment

```
GET /api/v1/community/posts/:id/comments
```

**Query params**: `limit` (default 20), `offset`

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "postId": 1,
      "userId": 1,
      "parentCommentId": null,
      "content": "string",
      "createdAt": "ISO8601",
      "updatedAt": "ISO8601",
      "user": {
        "id": 1,
        "fullName": "string",
        "avatarUrl": "string | null"
      },
      "replies": []
    }
  ],
  "total": 45
}
```

---

### 7.8 Gửi comment

```
POST /api/v1/community/posts/:id/comments
Authorization: Bearer <token>
```

**Request body**
```json
{
  "content": "string",
  "parentCommentId": null
}
```

**Response 201** – Comment object.

---

### 7.9 Xóa comment

```
DELETE /api/v1/community/posts/:postId/comments/:commentId
Authorization: Bearer <token>
```

---

## 8. 🔔 Notifications

> **Lưu ý:** `type` enum: `LIKE | COMMENT | INVITE | SUGGESTION | SYSTEM`. `referenceType` enum: `POST | COMMENT | TRIP | TRIP_INVITE`.

### 8.1 Danh sách thông báo

```
GET /api/v1/notifications
Authorization: Bearer <token>
```

**Query params**: `isRead` (boolean?), `limit` (default 20), `offset`

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "userId": 1,
      "senderId": 2,
      "type": "LIKE | COMMENT | INVITE | SUGGESTION | SYSTEM",
      "referenceType": "POST | COMMENT | TRIP | TRIP_INVITE | null",
      "referenceId": 5,
      "title": "string",
      "content": "string",
      "isRead": false,
      "readAt": "ISO8601 | null",
      "createdAt": "ISO8601",
      "sender": {
        "id": 2,
        "fullName": "string",
        "avatarUrl": "string | null"
      }
    }
  ],
  "unreadCount": 3,
  "total": 20
}
```

---

### 8.2 Đánh dấu đã đọc (một thông báo)

```
PATCH /api/v1/notifications/:id/read
Authorization: Bearer <token>
```

**Response 200**
```json
{ "id": 1, "isRead": true, "readAt": "ISO8601" }
```

---

### 8.3 Đánh dấu tất cả đã đọc

```
PATCH /api/v1/notifications/read-all
Authorization: Bearer <token>
```

**Response 200**
```json
{ "updatedCount": 5 }
```

---

## 9. 💳 Payment & TripPackage

### 9.1 Danh sách gói nâng cấp

```
GET /api/v1/trip-packages
```

**Response 200**
```json
{
  "data": [
    {
      "id": 1,
      "code": "STARTER | EXPLORER | PREMIUM",
      "name": "string",
      "tripCount": 5,
      "price": 99000,
      "description": "string | null",
      "isActive": true
    }
  ]
}
```

---

### 9.2 Tạo đơn thanh toán

```
POST /api/v1/payments
Authorization: Bearer <token>
```

**Request body**
```json
{
  "tripPackageId": 1,
  "paymentMethod": "MOMO | VNPAY | VISA | MASTERCARD"
}
```

**Response 201**
```json
{
  "id": 1,
  "userId": 1,
  "tripPackageId": 1,
  "paymentType": "USER_TRIP_PACKAGE",
  "amount": 99000,
  "paymentMethod": "MOMO",
  "transactionCode": "string",
  "status": "PENDING",
  "createdAt": "ISO8601",
  "paymentUrl": "string"
}
```

---

### 9.3 Kiểm tra trạng thái thanh toán

```
GET /api/v1/payments/:id
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "id": 1,
  "status": "PENDING | SUCCESS | FAILED | REFUNDED",
  "paidAt": "ISO8601 | null",
  "amount": 99000,
  "tripPackage": {
    "id": 1,
    "code": "STARTER",
    "name": "string",
    "tripCount": 5
  }
}
```

---

### 9.4 Lịch sử quota (TripQuotaLog)

```
GET /api/v1/users/me/quota-logs
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "remainingTrips": 3,
  "data": [
    {
      "id": 1,
      "userId": 1,
      "tripId": 1,
      "paymentId": 1,
      "action": "PURCHASE_TRIP_PACKAGE | GENERATE_TRIP | REGENERATE_TRIP | REFUND | ADMIN_ADJUST",
      "beforeTrips": 0,
      "changeTrips": 5,
      "afterTrips": 5,
      "description": "string | null",
      "createdAt": "ISO8601"
    }
  ]
}
```

---

## 10. 🗂️ Tóm tắt tất cả endpoints

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| `POST` | `/api/v1/auth/login` | ❌ | Đăng nhập |
| `POST` | `/api/v1/auth/register` | ❌ | Đăng ký |
| `POST` | `/api/v1/auth/refresh` | ❌ | Refresh token |
| `POST` | `/api/v1/auth/forgot-password` | ❌ | Gửi OTP |
| `POST` | `/api/v1/auth/verify-otp` | ❌ | Xác minh OTP |
| `POST` | `/api/v1/auth/reset-password` | ❌ | Đặt lại mật khẩu |
| `GET` | `/api/v1/users/me` | ✅ | Lấy profile |
| `PATCH` | `/api/v1/users/me` | ✅ | Cập nhật profile |
| `GET` | `/api/v1/users/me/favorites` | ✅ | DS địa điểm đã lưu |
| `GET` | `/api/v1/users/me/quota-logs` | ✅ | Lịch sử quota |
| `POST` | `/api/v1/upload` | ✅ | Upload ảnh |
| `GET` | `/api/v1/categories` | ❌ | Danh mục |
| `GET` | `/api/v1/places` | ❌ | DS địa điểm |
| `GET` | `/api/v1/places/search` | ❌ | Tìm kiếm |
| `GET` | `/api/v1/places/:id` | ❌ | Chi tiết địa điểm |
| `POST` | `/api/v1/places/:id/favorite` | ✅ | Lưu địa điểm |
| `DELETE` | `/api/v1/places/:id/favorite` | ✅ | Bỏ lưu |
| `GET` | `/api/v1/places/:placeId/reviews` | ❌ | Đánh giá của địa điểm |
| `POST` | `/api/v1/places/:placeId/reviews` | ✅ | Gửi đánh giá |
| `PATCH` | `/api/v1/places/:placeId/reviews/:reviewId` | ✅ | Sửa đánh giá |
| `DELETE` | `/api/v1/places/:placeId/reviews/:reviewId` | ✅ | Xóa đánh giá |
| `POST` | `/api/v1/conversations` | ✅ | Tạo cuộc hội thoại |
| `GET` | `/api/v1/conversations` | ✅ | DS cuộc hội thoại |
| `GET` | `/api/v1/conversations/:id/messages` | ✅ | Messages trong hội thoại |
| `POST` | `/api/v1/conversations/:id/messages` | ✅ | Gửi tin nhắn AI |
| `POST` | `/api/v1/trips` | ✅ | Tạo kế hoạch |
| `GET` | `/api/v1/trips` | ✅ | DS kế hoạch của tôi |
| `GET` | `/api/v1/trips/:id` | ✅ | Chi tiết kế hoạch |
| `GET` | `/api/v1/trips/:id/status` | ✅ | Trạng thái AI generating |
| `GET` | `/api/v1/trips/:id/proposal` | ✅ | Lịch trình AI đề xuất |
| `POST` | `/api/v1/trips/:id/confirm` | ✅ | Xác nhận kế hoạch |
| `POST` | `/api/v1/trips/:id/ai-edit` | ✅ | Chỉnh sửa bằng AI |
| `PATCH` | `/api/v1/trips/:id/apply-ai-edit` | ✅ | Áp dụng chỉnh sửa AI |
| `POST` | `/api/v1/trips/:tripId/days/:dayId/places` | ✅ | Thêm TripPlace thủ công |
| `POST` | `/api/v1/trips/:id/invites` | ✅ | Mời thành viên |
| `PATCH` | `/api/v1/trips/invites/:token` | ❌ | Chấp nhận/từ chối mời |
| `POST` | `/api/v1/trips/:id/suggestions` | ✅ | Gợi ý địa điểm |
| `PATCH` | `/api/v1/trips/:id/suggestions/:suggestionId` | ✅ | Phản hồi gợi ý |
| `GET` | `/api/v1/community/posts` | ❌ | DS bài đăng cộng đồng |
| `GET` | `/api/v1/community/posts/:id` | ❌ | Chi tiết bài đăng |
| `POST` | `/api/v1/community/posts` | ✅ | Tạo bài đăng |
| `PATCH` | `/api/v1/community/posts/:id` | ✅ | Cập nhật bài đăng |
| `DELETE` | `/api/v1/community/posts/:id` | ✅ | Xóa bài đăng |
| `POST` | `/api/v1/community/posts/:id/likes` | ✅ | Like bài đăng |
| `DELETE` | `/api/v1/community/posts/:id/likes` | ✅ | Bỏ like |
| `GET` | `/api/v1/community/posts/:id/comments` | ❌ | DS comment |
| `POST` | `/api/v1/community/posts/:id/comments` | ✅ | Gửi comment |
| `DELETE` | `/api/v1/community/posts/:id/comments/:commentId` | ✅ | Xóa comment |
| `GET` | `/api/v1/notifications` | ✅ | Danh sách thông báo |
| `PATCH` | `/api/v1/notifications/:id/read` | ✅ | Đánh dấu đã đọc |
| `PATCH` | `/api/v1/notifications/read-all` | ✅ | Đánh dấu tất cả đã đọc |
| `GET` | `/api/v1/trip-packages` | ❌ | DS gói nâng cấp |
| `POST` | `/api/v1/payments` | ✅ | Tạo đơn thanh toán |
| `GET` | `/api/v1/payments/:id` | ✅ | Trạng thái thanh toán |

---

## 11. ⚠️ Quy ước lỗi (Error Handling)

Mọi lỗi đều theo schema `ApiErrorBody` (đã có trong `api-client.ts`):

```json
{
  "statusCode": 400,
  "message": "Email không hợp lệ",
  "error": "Bad Request",
  "path": "/api/v1/auth/login",
  "timestamp": "2027-05-15T08:00:00.000Z"
}
```

- **400** – Validation lỗi (message có thể là mảng string[])
- **401** – Token hết hạn / không có quyền
- **403** – Không có quyền truy cập resource
- **404** – Không tìm thấy
- **409** – Conflict (VD: email đã tồn tại, đã review địa điểm này rồi)
- **422** – Dữ liệu không hợp lệ về nghiệp vụ (VD: hết `remainingTrips`)
- **500** – Lỗi server

---

## 12. 📝 Ghi chú quan trọng cho Backend

1. **AI Trip Generation** nên chạy async (queue/job). Endpoint `POST /trips` trả về `202 Accepted` ngay, mobile sẽ polling `GET /trips/:id/status` mỗi 1 giây tại màn hình `trip-loading`.

2. **Upload ảnh** (review photos, cover image post): dùng `POST /api/v1/upload` trả về URL ảnh. Mobile gửi URL string, không phải file binary trực tiếp vào resource endpoint.

3. **Pagination** thống nhất dùng `limit` + `offset` (không dùng `page`).

4. **Token refresh**: `POST /api/v1/auth/refresh` – dùng `RefreshToken` model. Token có `platform` (WEB | IOS | ANDROID), `expiresAt`, `revoked`.

5. **Không có model Restaurant riêng** – toàn bộ địa điểm dùng chung `PlaceCache`. FE filter nhà hàng qua `categoryId` hoặc `types`.

6. **Community bài đăng** dùng `CommunityPost` (không phải `CommunityPlan`). Nếu post gắn với một Trip, `tripId` sẽ có giá trị và FE có thể hiển thị lịch trình đi kèm.

7. **Quota**: Mỗi lần `GENERATE_TRIP` hoặc `REGENERATE_TRIP`, `User.remainingTrips` giảm 1. `TripQuotaLog` ghi log tất cả thay đổi.

8. **Enums phải khớp chính xác** với schema:
   - `Gender`: `MALE | FEMALE | OTHER`
   - `UserStatus`: `ACTIVE | BANNED | DELETED`
   - `TripVisibility`: `PRIVATE | PUBLIC`
   - `TripStatus`: `DRAFT | PLANNING | COMPLETED | CANCELLED`
   - `TripMemberStatus`: `ACTIVE | LEFT`
   - `InviteStatus`: `PENDING | ACCEPTED | REJECTED | EXPIRED`
   - `SuggestionStatus`: `PENDING | ACCEPTED | REJECTED`
   - `ConversationStatus`: `ACTIVE | CLOSED`
   - `MessageSender`: `USER | AI`
   - `MessageType`: `TEXT | TRIP | PLACE | SYSTEM`
   - `AIAction`: `GENERATE_TRIP | EDIT_TRIP | REGENERATE_TRIP | PLACE_RECOMMENDATION`
   - `PostVisibility`: `PUBLIC | PRIVATE`
   - `PostStatus`: `ACTIVE | HIDDEN | DELETED`
   - `ReviewStatus`: `ACTIVE | HIDDEN | DELETED`
   - `NotificationType`: `LIKE | COMMENT | INVITE | SUGGESTION | SYSTEM`
   - `ReferenceType`: `POST | COMMENT | TRIP | TRIP_INVITE`
   - `TripPackageCode`: `STARTER | EXPLORER | PREMIUM`
   - `PaymentType`: `USER_TRIP_PACKAGE | REFUND`
   - `PaymentMethod`: `MOMO | VNPAY | VISA | MASTERCARD`
   - `PaymentStatus`: `PENDING | SUCCESS | FAILED | REFUNDED`
   - `QuotaAction`: `PURCHASE_TRIP_PACKAGE | GENERATE_TRIP | REGENERATE_TRIP | REFUND | ADMIN_ADJUST`
   - `PhotoSource`: `SEED_WIKIMEDIA | SEED_UNSPLASH | USER_UPLOAD | OWNER_UPLOAD`
   - `BusinessStatus`: `OPERATIONAL | CLOSED_TEMPORARILY | CLOSED_PERMANENTLY`
   - `CacheStatus`: `VALID | EXPIRED`
   - `Platform`: `WEB | IOS | ANDROID`

---

## 1. 🔐 Authentication

### 1.1 Đăng nhập

```
POST /api/v1/auth/login
```

**Request body**
```json
{
  "email": "user@example.com",
  "password": "string"
}
```

**Response 200**
```json
{
  "accessToken": "JWT string",
  "refreshToken": "string",
  "user": {
    "id": "uuid",
    "name": "string",
    "email": "string",
    "avatarUrl": "string | null"
  }
}
```

---

### 1.2 Đăng ký

```
POST /api/v1/auth/register
```

**Request body**
```json
{
  "name": "string",
  "email": "user@example.com",
  "password": "string"
}
```

**Response 201** – trả về cùng schema như login.

---

### 1.3 Quên mật khẩu – Gửi OTP

```
POST /api/v1/auth/forgot-password
```

**Request body**
```json
{ "email": "user@example.com" }
```

**Response 200**
```json
{ "message": "OTP đã được gửi về email." }
```

---

### 1.4 Xác minh OTP

```
POST /api/v1/auth/verify-otp
```

**Request body**
```json
{
  "email": "user@example.com",
  "otp": "123456"
}
```

**Response 200**
```json
{ "resetToken": "short-lived JWT for password reset" }
```

---

### 1.5 Đặt lại mật khẩu

```
POST /api/v1/auth/reset-password
```

**Request body**
```json
{
  "resetToken": "string",
  "newPassword": "string"
}
```

**Response 200**
```json
{ "message": "Mật khẩu đã được cập nhật." }
```

---

## 2. 👤 User / Profile

### 2.1 Lấy thông tin cá nhân

```
GET /api/v1/users/me
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "id": "uuid",
  "name": "string",
  "email": "string",
  "bio": "string | null",
  "avatarUrl": "string | null",
  "stats": {
    "tripsCount": 12,
    "reviewsCount": 45,
    "followersCount": 1200
  }
}
```

---

### 2.2 Cập nhật thông tin cá nhân

```
PATCH /api/v1/users/me
Authorization: Bearer <token>
```

**Request body** (tất cả optional)
```json
{
  "name": "string",
  "bio": "string",
  "avatarUrl": "string"
}
```

**Response 200** – trả về user object đã cập nhật.

---

## 3. 🗺️ Places (Địa điểm)

### 3.1 Lấy danh sách địa điểm phổ biến

```
GET /api/v1/places/popular
```

**Query params**
| Param | Type | Mô tả |
|---|---|---|
| `category` | string? | `"beach"`, `"city"`, `"nature"` |
| `limit` | number? | Mặc định 10 |

**Response 200**
```json
{
  "data": [
    {
      "id": "uuid",
      "name": "Vịnh Hạ Long",
      "tag": "DI SẢN THẾ GIỚI",
      "imageUrl": "string",
      "isLarge": true,
      "searchCount": "1.2k tìm kiếm"
    }
  ]
}
```

---

### 3.2 Chi tiết địa điểm

```
GET /api/v1/places/:id
```

**Response 200**
```json
{
  "id": "uuid",
  "name": "Vịnh Hạ Long",
  "location": "Quảng Ninh, Việt Nam",
  "description": "string",
  "rating": 4.9,
  "reviewCount": 2000,
  "activityCount": 15,
  "weatherCelsius": 28,
  "tags": ["Tàu thuyền", "Kayak", "Đảo đá vôi"],
  "highlights": ["Tàu thuyền", "Kayak"],
  "experiences": [
    {
      "id": "uuid",
      "title": "string",
      "subtitle": "string",
      "imageUrl": "string",
      "isLarge": true
    }
  ],
  "gallery": ["imageUrl1", "imageUrl2"],
  "isBookmarked": false
}
```

---

### 3.3 Tìm kiếm địa điểm

```
GET /api/v1/places/search
```

**Query params**
| Param | Type | Mô tả |
|---|---|---|
| `q` | string | Từ khóa tìm kiếm |
| `sort` | string? | `"relevant"`, `"rating"`, `"price_asc"`, `"price_desc"` |
| `maxPrice` | number? | Giá tối đa (VNĐ) |
| `minRating` | number? | Rating tối thiểu (1-5) |
| `limit` | number? | Mặc định 20 |
| `offset` | number? | Phân trang |

**Response 200**
```json
{
  "data": [ /* Place[] */ ],
  "total": 100,
  "limit": 20,
  "offset": 0
}
```

---

### 3.4 Lưu/bỏ lưu địa điểm (Bookmark)

```
POST /api/v1/places/:id/bookmark
DELETE /api/v1/places/:id/bookmark
Authorization: Bearer <token>
```

---

## 4. 🤖 AI / Chat

### 4.1 Gửi tin nhắn tới AI

```
POST /api/v1/ai/chat
Authorization: Bearer <token>
```

**Request body**
```json
{
  "message": "Gợi ý quán ăn ngon ở Đà Lạt",
  "sessionId": "uuid | null"
}
```

**Response 200**
```json
{
  "sessionId": "uuid",
  "reply": "string",
  "tip": "string | null",
  "cards": [
    {
      "id": "uuid",
      "name": "string",
      "badge": "string",
      "description": "string",
      "price": "string",
      "rating": "4.9",
      "imageUrl": "string"
    }
  ],
  "hasActions": true
}
```

---

### 4.2 Lịch sử chat

```
GET /api/v1/ai/chat/history
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "sessions": [
    {
      "id": "uuid",
      "title": "Quán ăn Đà Lạt",
      "lastMessage": "string",
      "createdAt": "ISO8601"
    }
  ]
}
```

---

## 5. ✈️ Trip Plans (Kế hoạch chuyến đi cá nhân)

### 5.1 Tạo kế hoạch mới (từ màn hình "Tạo kế hoạch")

```
POST /api/v1/trips
Authorization: Bearer <token>
```

**Request body**
```json
{
  "name": "Hành trình khám phá Đà Lạt - Ninh Thuận",
  "startDate": "2027-05-15",
  "endDate": "2027-05-20",
  "peopleCount": 2,
  "budgetMillionVnd": 10,
  "transport": "car",
  "isPublic": false,
  "placeIds": ["uuid-dalat", "uuid-ninhtuan"],
  "needs": ["sightseeing", "dining"],
  "styles": ["explore", "relax"]
}
```

> **Lưu ý:** Sau khi tạo, BE gọi AI để generate lịch trình → trả về `tripId` ngay (202 Accepted) để mobile chuyển sang màn hình loading.

**Response 202**
```json
{
  "tripId": "uuid",
  "status": "generating"
}
```

---

### 5.2 Polling / Lấy trạng thái AI generating

```
GET /api/v1/trips/:tripId/status
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "tripId": "uuid",
  "status": "generating | done | failed",
  "progressPercent": 60
}
```

---

### 5.3 Lấy proposal (lịch trình AI đề xuất)

```
GET /api/v1/trips/:tripId/proposal
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "tripId": "uuid",
  "destination": "Đà Lạt",
  "days": [
    {
      "dayNumber": 1,
      "dayTitle": "Khám phá thung lũng",
      "activities": [
        {
          "id": "uuid",
          "time": "08:00",
          "title": "Cà phê sáng ngắm mây",
          "description": "string",
          "tip": "string | null",
          "tag": {
            "type": "ai | save",
            "text": "Tiết kiệm 30%",
            "icon": "flash-outline | null"
          }
        }
      ]
    }
  ],
  "estimatedCostVnd": 1200000,
  "costBreakdown": [
    { "id": "food", "name": "Ẩm thực", "icon": "restaurant-outline", "amount": "450.000đ" },
    { "id": "transport", "name": "Di chuyển", "icon": "car-outline", "amount": "350.000đ" },
    { "id": "accommodation", "name": "Lưu trú", "icon": "bed-outline", "amount": "400.000đ" }
  ]
}
```

---

### 5.4 Xác nhận kế hoạch (đồng ý với proposal)

```
POST /api/v1/trips/:tripId/confirm
Authorization: Bearer <token>
```

**Response 201**
```json
{
  "tripId": "uuid",
  "status": "confirmed",
  "timeRange": "15/05 - 20/05/2027"
}
```

---

### 5.5 Lấy chi tiết kế hoạch đã xác nhận

```
GET /api/v1/trips/:tripId
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "tripId": "uuid",
  "name": "Đà Lạt Tour",
  "destination": "string",
  "timeRange": "15/05 - 20/05/2027",
  "progressPercent": 45,
  "coverImageUrl": "string",
  "members": {
    "count": 4,
    "leader": {
      "id": "uuid",
      "name": "string",
      "avatarUrl": "string",
      "role": "Trưởng nhóm"
    },
    "others": [
      { "id": "uuid", "avatarUrl": "string" }
    ]
  },
  "timeline": [
    {
      "id": "uuid",
      "time": "09:00 AM",
      "title": "string",
      "location": "string",
      "imageUrl": "string",
      "status": "confirmed | pending"
    }
  ]
}
```

---

### 5.6 Chỉnh sửa kế hoạch bằng AI (trip-ai-chat)

```
POST /api/v1/trips/:tripId/ai-edit
Authorization: Bearer <token>
```

**Request body**
```json
{
  "message": "Đổi quán ăn trưa thành nhà hàng view đẹp hơn"
}
```

**Response 200**
```json
{
  "reply": "string",
  "quickUpdates": ["string"],
  "tip": "string | null",
  "hasConfirmAction": true
}
```

---

### 5.7 Áp dụng chỉnh sửa AI vào lịch trình

```
PATCH /api/v1/trips/:tripId/apply-ai-edit
Authorization: Bearer <token>
```

**Response 200** – trả về timeline đã cập nhật (same as `GET /trips/:tripId`).

---

### 5.8 Thêm timeline item (thủ công)

```
POST /api/v1/trips/:tripId/timeline
Authorization: Bearer <token>
```

**Request body**
```json
{
  "time": "02:00 PM",
  "title": "string",
  "location": "string",
  "imageUrl": "string | null"
}
```

---

### 5.9 Thêm thành viên vào kế hoạch

```
POST /api/v1/trips/:tripId/members
Authorization: Bearer <token>
```

**Request body**
```json
{ "email": "friend@example.com" }
```

---

### 5.10 Danh sách kế hoạch của tôi

```
GET /api/v1/trips
Authorization: Bearer <token>
```

**Query params**: `status` (optional: `"upcoming"`, `"completed"`)

---

## 6. 🌍 Community Plans (Kế hoạch cộng đồng)

### 6.1 Danh sách kế hoạch cộng đồng

```
GET /api/v1/community/plans
```

**Query params**
| Param | Type | Mô tả |
|---|---|---|
| `category` | string? | `"all"`, `"nature"`, `"food"` |
| `sort` | string? | `"popular"`, `"newest"` |
| `limit` | number? | Mặc định 10 |
| `offset` | number? | Phân trang |

**Response 200**
```json
{
  "data": [
    {
      "id": "uuid",
      "title": "Đà Lạt Tour",
      "location": "Đà Lạt, Lâm Đồng",
      "duration": "4 Ngày 3 Đêm",
      "price": "4.5M",
      "priceType": "/ khách",
      "likes": 1200,
      "copies": 340,
      "author": {
        "id": "uuid",
        "name": "Minh Anh",
        "avatarUrl": "string"
      },
      "coverImage": "url | null",
      "gridImages": {
        "left": "url",
        "topRight": "url",
        "bottomRight": "url"
      },
      "isGridImage": true,
      "category": "nature"
    }
  ],
  "total": 50
}
```

---

### 6.2 Chi tiết kế hoạch cộng đồng

```
GET /api/v1/community/plans/:planId
```

**Response 200**
```json
{
  "id": "uuid",
  "title": "Đà Lạt Tour",
  "author": {
    "id": "uuid",
    "name": "Minh Anh",
    "avatarUrl": "string"
  },
  "heroImage": "string",
  "duration": "4 Ngày 3 Đêm",
  "budget": "4.5M VND",
  "likesCount": "1.2k",
  "note": "string",
  "days": [
    {
      "dayNumber": 1,
      "title": "Ngày 1: Trở về và thư giãn",
      "isDashed": false,
      "activities": [
        {
          "id": "uuid",
          "timeTag": "08:30 • MORNING COFFEE",
          "name": "An Café",
          "description": "string",
          "imageUrl": "string | null",
          "icon": "string | null"
        }
      ]
    }
  ]
}
```

---

### 6.3 Like kế hoạch cộng đồng

```
POST /api/v1/community/plans/:planId/like
DELETE /api/v1/community/plans/:planId/like
Authorization: Bearer <token>
```

---

### 6.4 Sao chép (clone) kế hoạch cộng đồng vào kế hoạch của tôi

```
POST /api/v1/community/plans/:planId/copy
Authorization: Bearer <token>
```

**Response 201**
```json
{
  "tripId": "uuid",
  "message": "Đã sao chép kế hoạch thành công."
}
```

---

### 6.5 Tạo kế hoạch cộng đồng mới (từ FAB ở màn hình Community)

```
POST /api/v1/community/plans
Authorization: Bearer <token>
```

**Request body**
```json
{
  "title": "string",
  "location": "string",
  "duration": "4 Ngày 3 Đêm",
  "budgetVnd": 4500000,
  "note": "string",
  "coverImageUrl": "string | null",
  "gridImages": {
    "left": "url | null",
    "topRight": "url | null",
    "bottomRight": "url | null"
  },
  "category": "nature | food | city",
  "days": [
    {
      "dayNumber": 1,
      "title": "Ngày 1: Tiêu đề",
      "activities": [
        {
          "timeTag": "08:30 • MORNING COFFEE",
          "name": "Tên địa điểm",
          "description": "string",
          "imageUrl": "string | null"
        }
      ]
    }
  ]
}
```

**Response 201** – trả về `CommunityPlanDetail` object.

---

## 7. ⭐ Reviews (Đánh giá nhà hàng / địa điểm)

### 7.1 Danh sách đánh giá của địa điểm / nhà hàng

```
GET /api/v1/reviews
```

**Query params**: `placeId` (required) hoặc `restaurantId` (required)

**Response 200**
```json
{
  "data": [
    {
      "id": "uuid",
      "user": {
        "name": "string",
        "avatarUrl": "string"
      },
      "rating": 5,
      "text": "string",
      "photos": ["url1", "url2"],
      "date": "12/05/2027"
    }
  ],
  "avgRating": 4.8,
  "totalCount": 124
}
```

---

### 7.2 Gửi đánh giá mới

```
POST /api/v1/reviews
Authorization: Bearer <token>
```

**Request body**
```json
{
  "placeId": "uuid | null",
  "restaurantId": "uuid | null",
  "rating": 5,
  "comment": "string",
  "photoUrls": ["url1", "url2"]
}
```

**Response 201**
```json
{ "id": "uuid", "message": "Đánh giá đã được ghi nhận." }
```

---

## 8. 🍽️ Restaurant (Nhà hàng)

### 8.1 Chi tiết nhà hàng

```
GET /api/v1/restaurants/:id
```

**Response 200**
```json
{
  "id": "uuid",
  "name": "Tiệm Nướng Trong Rừng",
  "location": "Đà Lạt, Lâm Đồng",
  "heroImageUrl": "string",
  "rating": 4.8,
  "reviewCount": 124,
  "gallery": ["url1", "url2", "url3"],
  "ratingCategories": [
    { "label": "Hương vị", "icon": "restaurant-outline", "score": "9.2" },
    { "label": "Phục vụ", "icon": "people-outline", "score": "8.8" },
    { "label": "Không gian", "icon": "leaf-outline", "score": "9.5" },
    { "label": "Giá cả", "icon": "cash-outline", "score": "8.0" }
  ]
}
```

---

## 9. 🔔 Notifications

### 9.1 Danh sách thông báo

```
GET /api/v1/notifications
Authorization: Bearer <token>
```

**Response 200**
```json
{
  "data": [
    {
      "id": "uuid",
      "type": "like | copy | trip_update | system",
      "title": "string",
      "body": "string",
      "isRead": false,
      "createdAt": "ISO8601"
    }
  ],
  "unreadCount": 3
}
```

---

### 9.2 Đánh dấu đã đọc

```
PATCH /api/v1/notifications/:id/read
Authorization: Bearer <token>
```

---

## 10. 🗂️ Tóm tắt tất cả endpoints

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| `POST` | `/api/v1/auth/login` | ❌ | Đăng nhập |
| `POST` | `/api/v1/auth/register` | ❌ | Đăng ký |
| `POST` | `/api/v1/auth/forgot-password` | ❌ | Gửi OTP |
| `POST` | `/api/v1/auth/verify-otp` | ❌ | Xác minh OTP |
| `POST` | `/api/v1/auth/reset-password` | ❌ | Đặt lại mật khẩu |
| `GET` | `/api/v1/users/me` | ✅ | Lấy profile |
| `PATCH` | `/api/v1/users/me` | ✅ | Cập nhật profile |
| `GET` | `/api/v1/places/popular` | ❌ | Địa điểm phổ biến |
| `GET` | `/api/v1/places/:id` | ❌ | Chi tiết địa điểm |
| `GET` | `/api/v1/places/search` | ❌ | Tìm kiếm |
| `POST` | `/api/v1/places/:id/bookmark` | ✅ | Lưu địa điểm |
| `DELETE` | `/api/v1/places/:id/bookmark` | ✅ | Bỏ lưu địa điểm |
| `POST` | `/api/v1/ai/chat` | ✅ | Chat với AI |
| `GET` | `/api/v1/ai/chat/history` | ✅ | Lịch sử chat |
| `POST` | `/api/v1/trips` | ✅ | Tạo kế hoạch |
| `GET` | `/api/v1/trips` | ✅ | DS kế hoạch của tôi |
| `GET` | `/api/v1/trips/:id/status` | ✅ | Trạng thái AI generating |
| `GET` | `/api/v1/trips/:id/proposal` | ✅ | Lịch trình AI đề xuất |
| `POST` | `/api/v1/trips/:id/confirm` | ✅ | Xác nhận kế hoạch |
| `GET` | `/api/v1/trips/:id` | ✅ | Chi tiết kế hoạch |
| `POST` | `/api/v1/trips/:id/ai-edit` | ✅ | Chỉnh sửa bằng AI |
| `PATCH` | `/api/v1/trips/:id/apply-ai-edit` | ✅ | Áp dụng chỉnh sửa AI |
| `POST` | `/api/v1/trips/:id/timeline` | ✅ | Thêm timeline item |
| `POST` | `/api/v1/trips/:id/members` | ✅ | Thêm thành viên |
| `GET` | `/api/v1/community/plans` | ❌ | DS kế hoạch cộng đồng |
| `GET` | `/api/v1/community/plans/:id` | ❌ | Chi tiết kế hoạch cộng đồng |
| `POST` | `/api/v1/community/plans` | ✅ | Tạo kế hoạch cộng đồng |
| `POST` | `/api/v1/community/plans/:id/like` | ✅ | Like kế hoạch |
| `DELETE` | `/api/v1/community/plans/:id/like` | ✅ | Bỏ like |
| `POST` | `/api/v1/community/plans/:id/copy` | ✅ | Sao chép kế hoạch |
| `GET` | `/api/v1/reviews` | ❌ | Danh sách đánh giá |
| `POST` | `/api/v1/reviews` | ✅ | Gửi đánh giá |
| `GET` | `/api/v1/restaurants/:id` | ❌ | Chi tiết nhà hàng |
| `GET` | `/api/v1/notifications` | ✅ | Thông báo |
| `PATCH` | `/api/v1/notifications/:id/read` | ✅ | Đánh dấu đã đọc |

---

## 11. ⚠️ Quy ước lỗi (Error Handling)

Mọi lỗi đều theo schema `ApiErrorBody` (đã có trong `api-client.ts`):

```json
{
  "statusCode": 400,
  "message": "Email không hợp lệ",
  "error": "Bad Request",
  "path": "/api/v1/auth/login",
  "timestamp": "2027-05-15T08:00:00.000Z"
}
```

- **400** – Validation lỗi (message có thể là mảng string[])
- **401** – Token hết hạn / không có quyền
- **403** – Không có quyền truy cập resource
- **404** – Không tìm thấy
- **409** – Conflict (VD: email đã tồn tại)
- **422** – Dữ liệu không hợp lệ về nghiệp vụ
- **500** – Lỗi server

---

## 12. 📝 Ghi chú cho Backend

1. **AI Trip Generation** nên chạy async (queue/job). Endpoint `POST /trips` trả về `202 Accepted` ngay, mobile sẽ polling `GET /trips/:id/status` mỗi 1 giây tại màn hình `trip-loading`.

2. **Upload ảnh** (review photos, community plan images): cần thêm endpoint `POST /api/v1/upload` trả về URL ảnh trước khi submit form. Mobile sẽ gửi URL string, không phải file binary.

3. **Pagination** thống nhất dùng `limit` + `offset` (không dùng `page`).

4. **Token refresh**: cần endpoint `POST /api/v1/auth/refresh` để làm mới accessToken bằng refreshToken.

5. **AI Chat Session**: `sessionId` null = tạo session mới, có giá trị = tiếp tục hội thoại cũ.
