# Feature: Place Report System

> **Status**: 📋 Backlog (Auth đã hoàn thành; Hệ thống hiện tại đang sử dụng endpoint báo sai đơn giản `POST /api/v1/places/:googlePlaceId/report` để trigger refresh cache sớm)  
> **Priority**: Medium  
> **Prerequisite**: User authentication (Đã xong)  
> **Created**: 2024-08-30  
> **Updated**: 2026-10-01  

## Bối cảnh

Google Maps không phải lúc nào cũng cập nhật kịp trạng thái địa điểm, đặc biệt
ở Việt Nam nơi quán xá đóng/mở rất nhanh. Cần cho user report trực tiếp trên
WeGo để bổ sung nguồn dữ liệu từ cộng đồng.

Hiện tại `PlacesService` đã có lazy refresh từ Google (stale-while-revalidate,
30 ngày TTL) và endpoint báo sai nhanh `POST /places/:googlePlaceId/report` (được bảo vệ bằng `JwtAuthGuard`), nhưng nếu muốn hệ thống kiểm duyệt chi tiết theo mô hình cộng đồng (PlaceClosureReport) thì cần mở rộng schema như bên dưới.

---

## Thiết kế

### 1. Tách 2 luồng report độc lập

Report "đóng cửa" và report "nội dung sai/trùng/vi phạm" là **2 nghiệp vụ khác
hẳn** — xử lý khác, threshold khác, hậu quả khác. Tách ngay từ đầu:

#### Luồng A: Place Closure Report (file này)

User báo địa điểm đã đóng cửa tạm / vĩnh viễn → ảnh hưởng `businessStatus`.

#### Luồng B: Content Report (thiết kế riêng, chưa cần làm)

User báo thông tin sai, ảnh vi phạm, địa điểm trùng → cần admin moderation
thuần túy, không liên quan `businessStatus`.

> ⚠️ **Không gộp 2 luồng vào cùng 1 enum/model.** Nếu gộp, sau này phải
> retrofit lại logic khi flow khác nhau.

---

### 2. Schema

```prisma
enum ClosureReportReason {
  CLOSED_TEMPORARILY
  CLOSED_PERMANENTLY
}

enum ReportStatus {
  PENDING     // Vừa tạo, chưa xử lý
  ACTIONED    // Đã được hệ thống/admin xử lý (place status đã đổi)
  DISMISSED   // Admin bác bỏ hoặc tự động dismiss (Google confirm vẫn mở)
}

model PlaceClosureReport {
  id            Int                  @id @default(autoincrement())
  userId        Int
  placeCacheId  Int
  reason        ClosureReportReason
  comment       String?              // User ghi chú thêm (tuỳ chọn)
  status        ReportStatus         @default(PENDING)
  resolvedAt    DateTime?            // Thời điểm report được xử lý
  createdAt     DateTime             @default(now())

  user       User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  placeCache PlaceCache @relation(fields: [placeCacheId], references: [id], onDelete: Cascade)

  @@unique([userId, placeCacheId, reason]) // 1 user chỉ report 1 lần/loại/địa điểm
  @@index([placeCacheId, status])
  @@index([userId])
}
```

**Điểm đáng chú ý:**

- `resolvedAt` + `status` trên từng report → admin dashboard query trực tiếp,
  không cần join/aggregate đếm row.
- `@@unique([userId, placeCacheId, reason])` → chặn spam, nhưng chỉ có ý nghĩa
  khi có auth thật.

---

### 3. Điều kiện report hợp lệ (chống abuse)

**Không đếm đầu người thuần tuý.** Chỉ tính report từ user đáng tin cậy:

```
Report hợp lệ = user thỏa MỘT TRONG các điều kiện:
  ├── Đã từng xem detail địa điểm này (có log)
  ├── Đã có địa điểm này trong Trip của mình
  ├── Đã review hoặc favorite địa điểm này
  └── Account age ≥ 7 ngày (chống tài khoản tạo mới để troll)
```

Điều kiện cụ thể có thể điều chỉnh — nhưng **phải có ít nhất 1 filter** thay
vì cho mọi user report bất kỳ địa điểm nào.

---

### 4. Logic xử lý tự động + thủ công

```
┌─────────────────────────────────────────────────────────────────┐
│                    User report "đóng cửa"                       │
│                           │                                     │
│        Kiểm tra điều kiện hợp lệ (mục 3)                       │
│              │ fail → 403                                       │
│              │ pass ↓                                           │
│       Lưu PlaceClosureReport (PENDING)                          │
│              │                                                  │
│       Đếm report PENDING cho place này                          │
│              │                                                  │
│    ┌─────────┴─────────────────────────────────┐                │
│    │ < 3 reports                               │ ≥ 3 reports    │
│    │ Không làm gì thêm                         │                │
│    │                                           │                │
│    │                        ┌───────────────────┤               │
│    │                        │ Tự động mark      │               │
│    │                        │ CLOSED_TEMPORARILY│               │
│    │                        │ (không phải       │               │
│    │                        │  PERMANENTLY)     │               │
│    │                        └───────────────────┘               │
│    │                                                            │
│    │           Admin review (sau này):                           │
│    │           ├── Confirm → CLOSED_PERMANENTLY                 │
│    │           └── Reject  → dismiss reports, giữ OPERATIONAL   │
│    │                                                            │
└────┴────────────────────────────────────────────────────────────┘
```

**Chỉ tự động `CLOSED_TEMPORARILY`, KHÔNG bao giờ tự động
`CLOSED_PERMANENTLY`** — quyết định đóng vĩnh viễn luôn cần admin.

---

### 5. Auto-reset khi Google confirm vẫn OPERATIONAL

**Vấn đề**: Nếu place bị mark `CLOSED_TEMPORARILY` do user report, nhưng thực
tế vẫn đang mở → sẽ bị kẹt ở trạng thái đóng mãi nếu không có cơ chế reset.

**Giải pháp**: Tích hợp vào `refreshPlaceFromGoogle()` đã có sẵn trong
`places.service.ts`:

```typescript
// Trong refreshPlaceFromGoogle() — đã implement (lazy refresh)
// THÊM logic:

if (googleData.businessStatus === 'OPERATIONAL') {
  // Google xác nhận vẫn mở → clear reports + reset status
  await this.prisma.placeClosureReport.updateMany({
    where: { placeCacheId: place.id, status: 'PENDING' },
    data: { status: 'DISMISSED', resolvedAt: new Date() },
  });
  // businessStatus sẽ được update thành OPERATIONAL
  // qua mapGoogleToCacheUpdate() bình thường
}
```

**Luồng hoàn chỉnh:**

```
User report → CLOSED_TEMPORARILY
           ↓
30 ngày sau, ai đó xem detail → trigger lazy refresh
           ↓
Google trả OPERATIONAL → auto dismiss reports + reset OPERATIONAL
           ↓
Place trở lại bình thường, xuất hiện lại trong search
```

---

### 6. API Endpoints

```
POST   /api/v1/places/:googlePlaceId/closure-reports
       Body: { reason: "CLOSED_TEMPORARILY", comment?: "..." }
       Auth: Required
       Response: 201 | 403 (không đủ điều kiện) | 409 (đã report rồi)

GET    /api/v1/places/:googlePlaceId/closure-reports
       Query: ?status=PENDING
       Auth: Admin only
       Response: { total, data: PlaceClosureReport[] }

PATCH  /api/v1/admin/closure-reports/:id
       Body: { status: "ACTIONED" | "DISMISSED" }
       Auth: Admin only
```

---

### 7. Response format cho client

Khi `getByGooglePlaceId()` trả về, thêm field:

```json
{
  "businessStatus": "CLOSED_TEMPORARILY",
  "closureInfo": {
    "reportCount": 4,
    "source": "community",
    "message": "Cộng đồng báo cáo địa điểm này tạm thời đóng cửa"
  }
}
```

Nếu `source: "google"` → data từ Google API.  
Nếu `source: "community"` → data từ user report → client hiện badge khác
(ví dụ: "⚠️ Cộng đồng cho biết đã đóng cửa" thay vì chỉ "Đã đóng cửa").

---

## Checklist trước khi implement

- [ ] Auth system hoàn thiện (login, JWT, userId thật)
- [ ] Có ≥1 trang detail place trên web hoặc mobile
- [ ] Quyết định cách track "user đã tương tác với place" (log view, hoặc
      chỉ dùng Trip/Review/Favorite đã có sẵn)
- [ ] Admin dashboard (tối thiểu: API endpoint duyệt report)

---

## Files cần tạo/sửa khi implement

```
api/prisma/schema.prisma              — thêm PlaceClosureReport model
api/src/modules/places/
  ├── dto/closure-report.dto.ts       — [NEW] DTO
  ├── closure-reports.service.ts      — [NEW] logic report + auto-threshold
  ├── closure-reports.controller.ts   — [NEW] endpoints
  ├── places.module.ts                — [MODIFY] register mới
  └── places.service.ts               — [MODIFY] refreshPlaceFromGoogle() thêm auto-dismiss
```
