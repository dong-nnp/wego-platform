# Hướng Dẫn Tích Hợp API Dành Cho Frontend AI (Frontend Integration Guide)

> **Mục Đích & Phạm Vi Tài Liệu:**  
> Tài liệu này được biên soạn độc quyền để **AI hoặc kỹ sư phát triển Frontend (Web / Mobile)** hiểu rõ toàn bộ **hợp đồng API, luồng chuyển đổi trạng thái (State Transitions), điều kiện kích hoạt hành động (Triggers), phân quyền người dùng (Role-based Logic) và các loại thông báo (UX Alerts / Modals / Toasts)** của hệ thống WeGo Platform.  
> 
> ⚠️ **Quy tắc thiết kế UI:** Tài liệu này **HOÀN TOÀN KHÔNG can thiệp vào phong cách thẩm mỹ giao diện** (màu sắc HEX, font chữ, border-radius, bố cục CSS). Phía Frontend tự do lựa chọn thiết kế giao diện phù hợp với Design System, nhưng **BẮT BUỘC tuân thủ chính xác các quy tắc luồng dữ liệu, điều kiện bật/tắt hành động và các cảnh báo UX** được quy định dưới đây.

---

## 1. Nguyên Tắc Cốt Lõi Phía Frontend (Core Principles)

### 1.1. Chuẩn Header Xác Thực (Authentication Header)
Mọi API yêu cầu đăng nhập phải gửi kèm Access Token theo định dạng:
```http
Authorization: Bearer <access_token>
```
Khi nhận mã lỗi **`401 Unauthorized`**:
1. Thử gọi API làm mới token: `POST /api/v1/auth/refresh` với `{ refreshToken: string }`.
2. Nếu refresh thành công: Lưu `accessToken` mới và retry lại request ban đầu.
3. Nếu refresh thất bại: Xóa sạch token khỏi storage/cookies, hiển thị Toast cảnh báo: *"Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!"* và điều hướng về `/login?redirect=${currentPath}`.

---

### 1.2. Phân Quyền Theo Dữ Liệu Thực (Role-Based Rendering)
Trong chi tiết chuyến đi (`GET /ai/trips/:id`), backend luôn trả về cờ boolean:
```typescript
{
  id: 10,
  userId: 1, // ID của chủ sở hữu
  isOwner: true | false // Frontend căn cứ vào cờ này để bật/tắt tính năng
}
```

| Tính năng / Thao tác | Chủ sở hữu (`isOwner === true`) | Thành viên (`isOwner === false`) | Khách vãng lai (Chưa tham gia) |
|---|---|---|---|
| **Xem lịch trình, timeline, bản đồ** | Toàn quyền xem | Toàn quyền xem | Chỉ xem tóm tắt qua `/join/:token` |
| **Thêm / Sửa / Xóa / Kéo thả địa điểm** | Toàn quyền thao tác | **Ẩn hoặc Disable** | Không có quyền |
| **Thêm / Xóa ngày lịch trình** | Toàn quyền thao tác | **Ẩn nút** | Không có quyền |
| **Chốt kế hoạch (`confirm-plan`)** | Toàn quyền thao tác | **Ẩn nút** | Không có quyền |
| **Chat AI sửa đổi chuyến đi** | Được phép chat & sửa | **Ẩn ô chat** (hoặc chỉ xem history) | Không có quyền |
| **Hoàn tác AI (`undo-edit`)** | Toàn quyền thao tác | **Ẩn nút** | Không có quyền |
| **Quy đổi Credit sang lượt sửa AI** | Toàn quyền thao tác | **Ẩn nút** | Không có quyền |
| **Tạo link mời & mã QR** | Toàn quyền tạo/hủy | **Ẩn nút** | Không có quyền |
| **Xóa thành viên khác** | Toàn quyền xóa | **Không được phép** | Không có quyền |
| **Tự rời khỏi chuyến đi** | **Không được phép** | **Được phép** (Nút "Rời trip") | Không áp dụng |
| **Tạo góp ý / đề xuất địa điểm** | Được phép | **Được phép** (Khi status = PLANNING) | Không có quyền |
| **Xóa vĩnh viễn chuyến đi** | Toàn quyền xóa | **Ẩn nút** | Không có quyền |

> 🔴 **Cảnh báo Frontend:** Không bao giờ để người dùng là Thành viên bấm vào các nút thao tác của Owner rồi nhận lỗi `403 Forbidden`. Hãy ẩn nút hoặc hiển thị ở dạng View-only kèm Tooltip giải thích rõ lý do.

---

### 1.3. Luồng Làm Mới Dữ Liệu (Data Freshness & Refetching)
Mỗi khi thực hiện một thao tác ghi (Mutation):
- **Thêm/Sửa/Xóa địa điểm, kéo thả reorder**: Backend tự động tính toán lại thời gian (`arrivalTime`) của tất cả các địa điểm phía sau theo thuật toán *Deterministic Cascade Engine*. Frontend cần refetch lại `GET /ai/trips/:id` (hoặc cập nhật optimistic state) để hiển thị giờ giấc chuẩn xác nhất.
- **Thêm/Xóa ngày**: Refetch lại `GET /ai/trips/:id` để đồng bộ lại danh sách tab ngày và ngày kết thúc (`endDate`).
- **Undo / Chốt kế hoạch / Đổi lượt sửa AI**: Refetch lại `GET /ai/trips/:id` để cập nhật badge số lượt còn lại và trạng thái trip.

---

## 2. Xác Thực & Hồ Sơ Cá Nhân (Auth & User Profile)

```
       ┌───────────────────────────────┐
       │   Đăng ký / Đăng nhập         │
       │   POST /auth/login            │
       │   POST /auth/register         │
       └──────────────┬────────────────┘
                      ▼
            Lưu token vào Cookie/Storage
                      ▼
       ┌───────────────────────────────┐
       │   Lấy thông tin tài khoản     │
       │   GET /users/me               │
       │   (fullName, avatar, credit)  │
       └──────────────┬────────────────┘
                      ▼
         Điều hướng đến Trang Chủ / Dashboard
```

### 2.1. Đăng ký & Đăng nhập
- **Đăng ký (`POST /auth/register`)**:
  - Gửi: `{ email, password, fullName }`.
  - Thành công: Nhận `{ accessToken, refreshToken, user }`. Lưu token và Toast: *"Đăng ký tài khoản thành công!"*, điều hướng vào ứng dụng.
  - Lỗi `409 Conflict`: Inline Alert dưới ô email: *"Email này đã được sử dụng. Vui lòng đăng nhập hoặc dùng email khác."*
- **Đăng nhập (`POST /auth/login`)**:
  - Gửi: `{ email, password }`.
  - Lỗi `401 Unauthorized`: Inline Alert: *"Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại."*
  - Lỗi `403 Forbidden`: Modal thông báo: *"Tài khoản của bạn đã bị khóa. Vui lòng liên hệ bộ phận hỗ trợ."*
- **Đăng nhập Google (`POST /auth/google`)**:
  - Gửi `{ idToken }` nhận được từ Google SDK.
- **Đăng xuất (`POST /auth/logout`)**:
  - Xóa token khỏi client, Toast: *"Đã đăng xuất thành công"*, điều hướng về `/`.

### 2.2. Quên Mật Khẩu (3 Bước)
1. **Bước 1 - Gửi OTP (`POST /auth/forgot-password`)**:
   - Gửi: `{ email }`.
   - Toast: *"Mã xác thực đã được gửi đến email của bạn!"*. Chuyển sang màn hình nhập OTP.
2. **Bước 2 - Xác thực OTP (`POST /auth/verify-otp`)**:
   - Gửi: `{ email, otp }`.
   - Nhận: `{ resetToken }`. Chuyển sang màn hình nhập mật khẩu mới.
   - Lỗi OTP sai/hết hạn: Inline Alert: *"Mã OTP không đúng hoặc đã hết hạn. Vui lòng thử lại!"*.
3. **Bước 3 - Đổi mật khẩu (`POST /auth/reset-password`)**:
   - Gửi: `{ resetToken, newPassword }`.
   - Toast: *"Đổi mật khẩu thành công! Hãy đăng nhập bằng mật khẩu mới."* -> Điều hướng về `/login`.

### 2.3. Hồ Sơ Cá Nhân & Ảnh Đại Diện
- **Lấy thông tin (`GET /users/me`)**:
  - Trả về: `{ id, fullName, email, avatarUrl, bio, remainingTrips, createdAt }`.
  - Lưu ý: Cột `remainingTrips` đại diện cho **số credit tạo chuyến đi bằng AI** còn lại của người dùng. Hãy hiển thị nổi bật trên thanh header hoặc trang cá nhân.
- **Cập nhật hồ sơ (`PATCH /users/me`)**:
  - Gửi: `{ fullName, bio, avatarUrl }`.
  - Toast: *"Cập nhật thông tin cá nhân thành công!"*.
- **Tải ảnh đại diện (`POST /upload?purpose=avatar`)**:
  - Gửi dạng `multipart/form-data` kèm trường `file`.
  - Hạn mức: Dung lượng tối đa 5MB, định dạng cho phép: `image/jpeg`, `image/png`, `image/webp`.
  - Nếu file không hợp lệ: Client-side Alert ngay lập tức: *"Vui lòng chọn ảnh định dạng JPG/PNG/WebP dung lượng dưới 5MB."*

---

## 3. Luồng Khởi Tạo Chuyến Đi Bằng AI (AI Generation Pipeline)

```
[Form Điền Nhu Cầu] ──POST /ai/trips/generate-trip──► [202 Accepted + tripId]
                                                              │
┌────────────────────────◄── Poll mỗi 2 giây ─────────────────┘
│
├── Trạng thái `GENERATING`        ──► Giữ màn hình chờ (Animation + Mẹo du lịch ngẫu nhiên)
├── Trạng thái `DRAFT`             ──► Dừng Poll, Toast thành công, Điều hướng sang `/trip/:id`
└── Trạng thái `GENERATION_FAILED` ──► Dừng Poll, Mở Alert lỗi, Báo tự động hoàn 1 credit
```

### 3.1. Bước 1: Gửi Yêu Cầu Tạo Chuyến Đi
- Gọi `POST /ai/trips/generate-trip` với payload:
  ```json
  {
    "destination": "Đà Lạt",
    "numberOfDays": 3,
    "startDate": "2027-04-10",
    "numberOfPeople": 2,
    "budget": 5000000,
    "travelCompanion": "Cặp đôi",
    "transportations": ["Xe máy", "Đi bộ"],
    "interests": ["Ẩm thực", "Check-in", "Thiên nhiên"],
    "arrivalTime": "09:00",
    "returnDepartureTime": "17:00"
  }
  ```
- **Xử lý phản hồi**:
  - **Mã 202 Accepted**: Nhận `{ tripId: number, status: 'GENERATING' }`. Chuyển ngay người dùng sang màn hình chờ Loading / Progress Screen.
  - **Mã 400 Bad Request (Hết credit)**:
    - Backend báo lỗi: *"Không đủ lượt tạo trip. Vui lòng nâng gói."*
    - **UX Action**: Mở **Paywall / Quota Modal**:
      - Tiêu đề: *"Hết lượt tạo chuyến đi bằng AI"*
      - Nội dung: *"Bạn đã sử dụng hết số credit tạo chuyến đi có sẵn. Vui lòng nâng cấp gói hoặc nạp thêm credit để trải nghiệm AI tự động lên lịch trình."*
      - Nút bấm: "Nạp thêm Credit" (Dẫn sang trang bảng giá) và "Tạo lịch trình thủ công".

### 3.2. Bước 2: Polling Trạng Thái
- Cứ mỗi 1.5s – 2s, gọi `GET /ai/trips/generate-trip/:tripId/status`.
- **Trạng thái `GENERATING`**:
  - Giữ loader quay đều, hiển thị thanh tiến trình giả lập (0% -> 90%) kèm các câu gợi ý mẹo du lịch vui vẻ để người dùng không cảm thấy lâu.
- **Trạng thái `DRAFT`**:
  - Hủy interval polling.
  - Hiển thị Toast: *"Lịch trình AI của bạn đã hoàn thành!"*.
  - Điều hướng ngay lập tức đến màn hình `/trip/${tripId}`.
- **Trạng thái `GENERATION_FAILED`**:
  - Hủy interval polling.
  - Hiển thị **Alert Dialog**:
    - Tiêu đề: *"Khởi tạo lịch trình chưa thành công"*
    - Nội dung: *"Hệ thống gặp sự cố trong quá trình phân tích địa điểm. 1 lượt tạo chuyến đã được tự động hoàn lại vào tài khoản của bạn. Vui lòng thử lại!"*
    - Nút bấm: "Thử lại" (quay về form) hoặc "Về trang chủ".

### 3.3. Cầu Nối Chat Tự Do Sang Form Tạo Chuyến (Build Trip Draft Bridge)
- Khi người dùng đang chat tự do với AI tại màn hình `/ai-chat` (`conversation.tripId === null`):
- Nếu user đề cập ý định muốn đi du lịch, nút **"Lên lịch trình từ cuộc trò chuyện này"** sẽ xuất hiện.
- Khi người dùng click nút:
  - Gọi `POST /ai/conversations/:id/build-trip-draft`.
  - Backend phân tích toàn bộ lịch sử trò chuyện và trả về bản phác thảo:
    `{ destination, numberOfDays, budget, interests, companions, estimatedCost }`.
  - Frontend mở Form Tạo Chuyến và **tự động điền sẵn (pre-fill)** các thông tin này vào form.
  - Người dùng kiểm tra lại, chỉnh sửa nếu muốn và bấm "Tạo lịch trình" (`POST /ai/trips/generate-trip`).

---

## 4. Quản Lý Vòng Đời Chuyến Đi (My Trips & Lifecycle)

```
Trang Danh Sách Chuyến Đi (/trips)
  ├── Tab "Tất cả"   (role=ALL)
  ├── Tab "Tôi tạo"  (role=OWNER)
  └── Tab "Được mời" (role=MEMBER)
        │
        ├── Thao tác sửa: Mở Modal (Tên, ngày, ngân sách) ──► PATCH /trips/:id
        └── Thao tác xóa: Mở Danger Modal Xác Nhận       ──► DELETE /trips/:id
```

### 4.1. Trang Danh Sách Chuyến Đi Của Tôi (`/trips`)
- Gọi `GET /trips?role=ALL&page=1&limit=10&status=...`.
- **Dữ liệu trên từng Thẻ Chuyến Đi (Trip Card)**:
  - `coverPhoto`: Ảnh đại diện tự động lấy từ địa điểm tham quan đầu tiên.
  - `title`: Tiêu đề chuyến đi.
  - `startDate` & `endDate`: Thời gian diễn ra.
  - `totalDays`: Số lượng ngày (từ `_count.days`).
  - `totalPlaces`: Số lượng địa điểm (từ `_count.places`).
  - `memberCount`: Số lượng thành viên tham gia (từ `_count.members`).
  - Badge trạng thái: `DRAFT` (Bản thảo), `PLANNING` (Đang lên kế hoạch), `CONFIRMED` (Đã chốt), `COMPLETED` (Đã hoàn thành), `CANCELLED` (Đã hủy).
  - Badge vai trò cá nhân: "Chủ chuyến đi" nếu `isOwner === true`, "Thành viên" nếu `isOwner === false`.
- **Trạng thái danh sách rỗng (Empty State)**:
  - Khi `total === 0`:
  - Tab "Tôi tạo": Hiển thị hình minh họa trống kèm thông điệp: *"Bạn chưa có chuyến đi nào. Hãy để AI giúp bạn lên kế hoạch chỉ trong vài giây!"* + Nút CTA: **"+ Tạo chuyến đi mới"**.
  - Tab "Được mời": Hiển thị: *"Bạn chưa tham gia chuyến đi nào cùng bạn bè."*.

### 4.2. Chỉnh Sửa Thông Tin Cơ Bản (`PATCH /trips/:tripId`)
- Chỉ cho phép Chủ sở hữu (`isOwner === true`).
- Mở Modal Chỉnh Sửa: Tiêu đề, Mô tả, Số người, Ngân sách dự kiến, Ngày bắt đầu, Ngày kết thúc, Quyền xem (`PUBLIC` / `PRIVATE`).
- **Validation Alert phía Client**:
  - Nếu `new Date(endDate) < new Date(startDate)`: Ngăn không cho bấm Lưu và hiển thị Inline Error: *"Ngày kết thúc không thể trước ngày bắt đầu!"*.
- Khi lưu thành công: Toast: *"Đã cập nhật thông tin chuyến đi!"*, đóng modal và cập nhật dữ liệu trên trang.

### 4.3. Xóa Vĩnh Viễn Chuyến Đi (`DELETE /trips/:tripId`)
- Chỉ cho phép Chủ sở hữu.
- Bắt buộc hiển thị **Danger Confirmation Modal**:
  - Tiêu đề: *"Xóa vĩnh viễn chuyến đi?"*
  - Nội dung: *"Hành động này sẽ xóa hoàn toàn toàn bộ lịch trình, các địa điểm, hình ảnh, lịch sử chat AI và danh sách thành viên của chuyến đi này. Thao tác này không thể hoàn tác!"*
  - Nút bấm: "Xác nhận xóa" (màu đỏ nguy hiểm) và "Hủy bỏ".
- Khi bấm xác nhận: Gọi `DELETE /trips/:tripId`.
- Thành công: Toast: *"Đã xóa chuyến đi thành công!"* và điều hướng người dùng về trang `/trips`.

---

## 5. Màn Hình Chi Tiết Chuyến Đi & Chốt Kế Hoạch (`/trip/:id`)

### 5.1. Chuyển Đổi Trạng Thái `DRAFT` sang `PLANNING`
- **Khi `trip.status === 'DRAFT'`**:
  - Ý nghĩa: Chuyến đi mới được sinh từ AI hoặc đang trong giai đoạn nháp riêng tư của Owner.
  - Hiển thị **Banner cảnh báo**: *"Chuyến đi đang ở chế độ Bản Thảo (Draft). Bạn có thể chat với AI hoặc tinh chỉnh lịch trình trước khi chốt kế hoạch chính thức."*
  - Hiển thị nút **"Chốt kế hoạch" (Confirm Plan)**: Chỉ hiển thị cho Chủ sở hữu.
  - Khi click vào nút: Hiển thị **Alert Confirm**:
    - Tiêu đề: *"Xác nhận chốt kế hoạch?"*
    - Nội dung: *"Sau khi chốt kế hoạch, bạn có thể tạo mã mời bạn bè cùng tham gia và đóng góp ý kiến cho lịch trình."*
    - Nút: "Đồng ý chốt" và "Để sau".
  - Khi đồng ý: Gọi `PATCH /ai/trips/:tripId/confirm-plan`.
  - Phản hồi: Toast: *"Kế hoạch đã được xác nhận chính thức!"*, trạng thái chuyển sang `PLANNING`, mở khóa tính năng mời bạn bè.
- **Khi `trip.status === 'PLANNING'`**:
  - Trạng thái cộng tác nhóm chính thức. Mở khóa tab "Thành viên", cho phép gửi góp ý và tạo link mời.

---

## 6. Trợ Lý AI Chỉnh Sửa Lịch Trình (AI Chat Drawer & Edit Limits)

```
[Nút Mở Chat AI] ──► Mở Drawer / Cửa Sổ Trò Chuyện
                           │
  Hiển thị Badge: "Lượt sửa AI: {usedAIEditCount} / {freeAIEditLimit}"
                           │
       User gửi yêu cầu chỉnh sửa: "Đổi điểm ăn trưa ngày 2 sang quán bún chả"
                           │
                           ▼ POST /ai/conversations/:id/messages
              ┌────────────┴────────────┐
       Còn lượt sửa                  Hết lượt sửa (400)
              │                                 │
  AI cập nhật lịch trình              Tự động bật Modal Quy Đổi:
  và trả về tin nhắn                  "Đổi 1 Credit = +5 Lượt sửa AI"
              │                                 │
  Hiển thị nút "↩ Hoàn tác"             User xác nhận:
  ở tin nhắn mới nhất                 POST /ai/trips/:id/convert-credit-to-edits
```

### 6.1. Hạn Mức Lượt Sửa AI & Badge Hiển Thị
- Dữ liệu từ API: `usedAIEditCount` (số lượt đã dùng), `freeAIEditLimit` (tổng hạn mức, ban đầu mặc định 3), `user.remainingTrips` (số credit tạo chuyến còn lại).
- **Badge hiển thị trên thanh Chat Header**:
  - Ví dụ: `⚡ Lượt chỉnh sửa AI: 2/3`.
  - Khi `usedAIEditCount >= freeAIEditLimit`: Đổi màu badge sang cảnh báo đỏ và hiện chữ `0 lượt còn lại`.

### 6.2. Kịch Bản Hết Lượt Sửa & Modal Quy Đổi Credit
- Khi người dùng gửi tin nhắn yêu cầu chỉnh sửa lịch trình mà đã hết lượt:
- Backend trả về tin nhắn cảnh báo hoặc mã lỗi `400 Bad Request`.
- **Hành động tức thì của Frontend**: Tự động hiển thị **Modal Quy Đổi Credit**:
  - Tiêu đề: *"Bạn đã dùng hết lượt chỉnh sửa AI miễn phí"*
  - Nội dung: *"Bạn có muốn sử dụng 1 credit tạo chuyến (tài khoản hiện còn **${remainingTrips}** credit) để đổi lấy **+5 lượt chỉnh sửa AI** cho chuyến đi này không?"*
  - Nếu `remainingTrips >= 1`:
    - Nút bấm chính: **"Đổi 1 Credit lấy +5 lượt sửa"** -> Gọi `POST /ai/trips/:tripId/convert-credit-to-edits`.
    - Sau khi gọi thành công: Toast: *"Đã nhận thêm 5 lượt chỉnh sửa AI!"*, đóng modal, cập nhật lại badge và cho phép người dùng tiếp tục chat.
  - Nếu `remainingTrips === 0`:
    - Ẩn nút quy đổi, hiển thị nút: **"Nạp thêm Credit"** dẫn sang màn hình mua gói.

### 6.3. Tính Năng Hoàn Tác AI (Undo Latest Edit)
- Sau mỗi lần AI sửa đổi lịch trình thành công, backend lưu lại một bản snapshot trạng thái trước khi sửa.
- **Nút "↩ Hoàn tác"**:
  - **Chỉ hiển thị ở duy nhất tin nhắn gần đây nhất của AI** có thực hiện sửa lịch trình.
  - Không hiển thị ở các tin nhắn cũ phía trên.
- **Khi người dùng bấm vào "Hoàn tác"**:
  - Mở **Confirmation Alert**:
    - Tiêu đề: *"Hoàn tác chỉnh sửa AI?"*
    - Nội dung: *"Lịch trình chuyến đi sẽ được khôi phục về trạng thái trước khi AI thực hiện thay đổi này. Bạn sẽ được hoàn lại 1 lượt chỉnh sửa AI."*
    - Nút: "Xác nhận hoàn tác" và "Hủy".
  - Khi xác nhận: Gọi `POST /ai/trips/:tripId/messages/:messageId/undo-edit`.
  - Phản hồi: Toast: *"Đã hoàn tác lịch trình thành công và hoàn lại 1 lượt sửa!"*, tự động tải lại timeline và ẩn nút hoàn tác này đi.

### 6.4. Xóa Cuộc Trò Chuyện (`DELETE /ai/conversations/:id`)
- Khi người dùng bấm xóa cuộc trò chuyện trong danh sách lịch sử chat:
  - **Trường hợp 1 (Cuộc trò chuyện gắn với Chuyến đi - `tripId !== null`)**:
    - Backend sẽ chặn lại với lỗi `400 Bad Request`.
    - **Frontend Toast/Alert**: *"Không thể xóa lịch sử chat của chuyến đi này — hãy xóa cả chuyến đi nếu bạn muốn dọn dẹp."* (Vì lịch sử chat chứa snapshot phục vụ tính năng Hoàn tác).
  - **Trường hợp 2 (Cuộc trò chuyện tự do - `tripId === null`)**:
    - Mở **Confirm Modal**: *"Bạn có chắc chắn muốn xóa cuộc trò chuyện này không?"*.
    - Bấm xác nhận: Gọi API xóa và xóa khỏi danh sách giao diện.

---

## 7. Thao Tác Chỉnh Sửa Lịch Trình (Itinerary Mutations)

```
Timeline Lịch Trình (Chỉ Chủ Chuyến Đi mới thấy các nút thao tác)
  ├── [+ Thêm ngày]       ──► POST /trips/:tripId/days
  ├── [Xóa ngày]          ──► DELETE /trips/:tripId/days/:dayId (Chặn khi chỉ còn 1 ngày)
  ├── [+ Thêm địa điểm]   ──► POST /ai/trips/:tripId/days/:dayId/places
  ├── [Sửa địa điểm]      ──► PATCH /ai/trips/:tripId/places/:placeId (Tự dồn giờ các điểm sau)
  ├── [Kéo thả đổi thứ tự] ──► PATCH /ai/trips/:tripId/places/reorder
  └── [Cảnh báo bữa ăn]   ──► PATCH /ai/trips/:tripId/days/:dayId/dismiss-meal-warning
```

### 7.1. Thêm & Xóa Ngày Lịch Trình
- **Thêm ngày mới**:
  - Vị trí nút: Nút `+` nằm cuối danh sách các tab ngày (Ngày 1, Ngày 2, Ngày 3, `[+]`).
  - Gọi `POST /trips/:tripId/days` (Body tùy chọn: `{ title?: string, note?: string }`).
  - Phản hồi: Backend tự động sinh ra ngày tiếp theo (`dayNumber = max + 1`) và kéo dài ngày kết thúc `endDate` thêm 1 ngày.
  - Toast: *"Đã thêm Ngày ${newDayNumber} vào lịch trình!"*, tự động chuyển active tab sang ngày mới thêm.
- **Xóa một ngày khỏi lịch trình**:
  - Vị trí nút: Icon thùng rác ở góc trên bên phải của tab ngày hoặc header của ngày đó.
  - **Điều kiện kiểm tra (Crucial Constraint)**:
    - Nếu chuyến đi chỉ có duy nhất 1 ngày (`trip.days.length <= 1`): **Disable nút xóa** và hiển thị Tooltip: *"Chuyến đi phải có ít nhất 1 ngày lịch trình."*.
  - Nếu `trip.days.length > 1`: Khi click, hiển thị **Danger Confirmation Modal**:
    - Tiêu đề: *"Xóa Ngày ${dayNumber} khỏi lịch trình?"*
    - Nội dung: *"Xóa ngày này sẽ xóa toàn bộ các địa điểm tham quan bên trong và tự động dồn số thứ tự các ngày phía sau lên trước. Hành động này không thể hoàn tác. Bạn có chắc chắn muốn xóa?"*
    - Nút bấm: "Xóa ngày" (màu đỏ) và "Hủy".
  - Khi xác nhận: Gọi `DELETE /trips/:tripId/days/:dayId`.
  - Phản hồi: Toast: *"Đã xóa ngày thành công!"*, tự động chuyển active tab về Ngày 1 hoặc ngày liền kề trước đó.

### 7.2. Thêm, Sửa, Xóa & Kéo Thả Địa Điểm
- **Thêm địa điểm vào ngày (`POST /ai/trips/:tripId/days/:dayId/places`)**:
  - Mở Drawer/Modal tìm kiếm địa điểm -> Chọn địa điểm và giờ dự kiến -> Gọi API.
  - Toast: *"Đã thêm địa điểm vào Ngày ${dayNumber}"*.
- **Sửa địa điểm (`PATCH /ai/trips/:tripId/places/:placeId`)**:
  - Cho phép sửa: Giờ đến (`arrivalTime`), Thời lượng tham quan (`duration`), Chi phí dự tính (`estimatedCost`), Phương tiện di chuyển (`transportation`), Ghi chú cá nhân (`note`).
  - **Hiệu ứng dồn giờ tự động**: Khi người dùng thay đổi thời gian của một điểm, backend tự động dồn giờ tất cả các điểm tiếp theo. Frontend refetch lại dữ liệu ngày để cập nhật timeline.
- **Xóa địa điểm (`DELETE /ai/trips/:tripId/places/:placeId`)**:
  - Mở **Confirm Alert**: *"Bạn có chắc chắn muốn xóa địa điểm này khỏi lịch trình không?"*.
  - Gọi API xóa -> Toast: *"Đã xóa địa điểm"*, timeline tự động đánh số lại từ 0..n-1 không bị khoảng trống.
- **Kéo thả đổi thứ tự (`PATCH /ai/trips/:tripId/places/reorder`)**:
  - Khi người dùng kéo thả (Drag & Drop) một địa điểm đổi vị trí trong ngày hoặc chuyển sang ngày khác:
  - Gửi: `{ placeId, targetDayId, targetOrderIndex }`.
  - Cập nhật giao diện tức thì (Optimistic Update). Nếu API trả về lỗi, tự động hoàn trả thẻ về vị trí ban đầu và Toast lỗi: *"Không thể sắp xếp lại vị trí. Vui lòng thử lại!"*.

### 7.3. Cảnh Báo Thiếu Bữa Ăn (Meal Warnings)
- Nếu trong một ngày, lịch trình không có địa điểm nào phục vụ bữa sáng (07:00–09:00), trưa (11:30–13:30) hoặc tối (18:00–20:00):
- Backend tính toán và trả về cảnh báo bữa ăn bị thiếu.
- **Giao diện hiển thị**: Khối cảnh báo màu vàng nhẹ đầu ngày:  
  `⚠️ Lịch trình ngày này chưa có địa điểm ăn trưa.` kèm nút **"Bỏ qua"**.
- Khi người dùng bấm "Bỏ qua":
  - Gọi `PATCH /ai/trips/:tripId/days/:dayId/dismiss-meal-warning` kèm `{ meal: 'LUNCH' }`.
  - Ẩn ngay khối cảnh báo đó khỏi ngày.

---

## 8. Lời Mời, Tham Gia & Cộng Tác Nhóm (Collaboration & Suggestions)

```
Chủ Chuyến Đi Tạo Link Mời (POST /trips/:id/invites)
       │
       ▼ Nhận URL + QR Code Base64
  Người được mời mở link (/join/:token) - Public Screen
       │
       ├── Chưa đăng nhập ──► Nút "Đăng nhập để tham gia" ──► /login?redirect=/join/:token
       │                                                              │
       └── Đã đăng nhập   ──► Nút "Tham gia chuyến đi"                ▼
                                      │                    Đăng nhập xong quay lại
                                      ▼
                      POST /trips/invites/:token/accept
                                      │
                         Toast chào mừng ──► Vào /trip/:id
```

### 8.1. Tạo & Quản Lý Link Mời (Chỉ Chủ Chuyến Đi)
- Bấm nút **"Mời bạn bè"** trên thanh công cụ chuyến đi:
  - Gọi `POST /trips/:tripId/invites`.
  - Nhận về: `{ inviteUrl: string, qrCodeDataUrl: string, expiresAt: string }`.
- Hiển thị **Modal Lời Mời & QR Code**:
  - Hiển thị hình ảnh mã QR lớn (từ `qrCodeDataUrl`).
  - Ô text chứa link mời kèm nút **"Sao chép link"**.
  - Khi bấm sao chép: Toast: *"Đã sao chép link mời vào bộ nhớ tạm!"*.
- Danh sách link đang hoạt động (`GET /trips/:tripId/invites`):
  - Kèm nút "Thu hồi link" (`DELETE /trips/:tripId/invites/:inviteId`).
  - Khi bấm thu hồi: Confirm Alert: *"Bạn có chắc muốn vô hiệu hóa link mời này? Những người có link sẽ không thể tham gia được nữa."*.

### 8.2. Màn Hình Xem Trước Lời Mời Công Khai (`/join/:token`)
- Đây là màn hình **Public (Không yêu cầu Header Token)**.
- Gọi `GET /trips/invites/:token` để lấy thông tin tóm tắt: Tiêu đề chuyến đi, điểm đến, số ngày, ảnh bìa, tên người mời.
- **Xử lý nút bấm hành động**:
  - **Nếu chưa đăng nhập**: Nút bấm mang nội dung: **"Đăng nhập để tham gia"**.
    - Click vào: Chuyển hướng sang `/login?redirect=/join/${token}`.
  - **Nếu đã đăng nhập**: Nút bấm mang nội dung: **"Tham gia chuyến đi"**.
    - Click vào: Gọi `POST /trips/invites/:token/accept`.
    - Phản hồi thành công: Toast: *"Chào mừng bạn đã gia nhập chuyến đi!"*, điều hướng ngay vào `/trip/${tripId}`.
    - Lỗi link hết hạn / đã bị thu hồi: Alert Modal: *"Link mời này đã hết hạn hoặc không còn hiệu lực. Vui lòng liên hệ chủ chuyến đi để nhận link mới."*.
    - Lỗi người dùng là chủ trip: Toast: *"Bạn chính là chủ sở hữu của chuyến đi này!"* -> Đưa thẳng vào trip.

### 8.3. Quản Lý Thành Viên & Tự Rời Khỏi Chuyến Đi
- Xem danh sách thành viên: `GET /trips/:tripId/members`.
- **Chủ trip xóa thành viên (`DELETE /trips/:tripId/members/:memberId`)**:
  - Confirm Alert: *"Bạn có chắc chắn muốn mời thành viên này ra khỏi chuyến đi không?"*.
  - Toast: *"Đã xóa thành viên khỏi chuyến đi"*.
- **Thành viên tự rời khỏi chuyến đi (`POST /trips/:tripId/leave`)**:
  - Chỉ hiển thị cho thành viên (`isOwner === false`).
  - Khi click nút "Rời chuyến đi":
    - Bắt buộc hiển thị **Confirm Alert**: *"Bạn có chắc chắn muốn rời khỏi chuyến đi này không? Bạn sẽ mất quyền xem và đóng góp vào lịch trình trừ khi được mời lại."*.
    - Khi đồng ý: Gọi API -> Toast: *"Đã rời khỏi chuyến đi"*, điều hướng về `/trips`.

### 8.4. Luồng Góp Ý / Đề Xuất Địa Điểm (Suggestions - Chỉ khi `PLANNING`)
- Thành viên không được trực tiếp sửa lịch trình, nhưng có thể gửi đề xuất cho Owner.
- **Gửi đề xuất (`POST /ai/trips/:tripId/suggestions`)**:
  - Payload: `{ content: string, placeCacheId?: number, tripPlaceId?: number }`.
  - Hạn mức: Mỗi thành viên có tối đa 10 góp ý ở trạng thái `PENDING`. Nếu vượt quá, backend báo lỗi: *"Bạn đã có 10 góp ý chưa xử lý. Vui lòng chờ chủ trip xem xét."*.
  - Toast: *"Đã gửi góp ý đến chủ chuyến đi!"*.
- **Tác giả rút lại góp ý (`DELETE /ai/trips/:tripId/suggestions/:id`)**:
  - Chỉ xóa được khi còn `PENDING`. Toast: *"Đã rút lại góp ý"*.
- **Chủ trip duyệt góp ý (`PATCH /ai/trips/:tripId/suggestions/:id/status`)**:
  - Owner xem danh sách góp ý, có 2 nút:
    - **"Chấp nhận"** -> Gửi `{ status: 'APPLIED' }` -> Toast: *"Đã chấp nhận đề xuất"*.
    - **"Bỏ qua"** -> Gửi `{ status: 'DISMISSED' }` -> Toast: *"Đã bỏ qua đề xuất"*.

---

## 9. Khám Phá, Yêu Thích & Đánh Giá Địa Điểm (Places, Favorites & Reviews)

### 9.1. Lưu / Bỏ Lưu Yêu Thích (Favorite Toggle)
- Nút icon Trái tim (Heart Icon) có thể xuất hiện tại: Card địa điểm tìm kiếm, Chi tiết địa điểm hoặc trên lịch trình.
- Khi người dùng click vào Trái tim:
  - Nếu chưa đăng nhập: Mở Modal yêu cầu đăng nhập.
  - Nếu đã đăng nhập: Gọi `POST /places/:id/favorite` (tham số `:id` hỗ trợ cả `googlePlaceId` dạng chuỗi lẫn `placeCacheId` dạng số).
  - Phản hồi từ backend: `{ isFavorite: boolean, message: string }`.
  - **Phản hồi UI ngay lập tức (Optimistic Feedback)**:
    - Nếu `isFavorite === true`: Icon đổi sang **Trái tim đặc (Filled Red)** + Toast: *"Đã lưu vào địa điểm yêu thích!"*.
    - Nếu `isFavorite === false`: Icon đổi sang **Trái tim rỗng (Outline Gray)** + Toast: *"Đã bỏ lưu khỏi danh sách yêu thích!"*.

### 9.2. Danh Sách Địa Điểm Đã Lưu Của Tôi
- Đường dẫn: `/profile/favorites` hoặc tab "Yêu thích".
- Gọi `GET /users/me/favorites?page=1&limit=10`.
- Hiển thị danh sách: Tên địa điểm, Địa chỉ, Số sao đánh giá (`rating`), Tổng số review, Ảnh đại diện (`coverPhoto`).
- **Trạng thái rỗng**: Khi chưa lưu điểm nào, hiển thị hình vẽ trống kèm thông điệp: *"Bạn chưa lưu địa điểm nào. Hãy khám phá và thả tim các điểm đến yêu thích nhé!"* + Nút: **"Khám phá địa điểm ngay"** dẫn sang `/places`.

### 9.3. Đánh Giá Địa Điểm (Reviews)
- **Xem đánh giá (`GET /places/:googlePlaceId/reviews?page=1&limit=10`)**: API công khai.
- **Xem đánh giá của chính mình (`GET /places/:googlePlaceId/reviews/me`)**:
  - Nếu trả về `null`: Hiển thị nút **"Viết đánh giá"**.
  - Nếu đã có review: Hiển thị box review của mình kèm nút "Chỉnh sửa" và "Xóa".
- **Viết đánh giá (`POST /places/:googlePlaceId/reviews`)**:
  - Gửi: `{ rating: 1..5, comment: string, photos?: string[] }`.
  - Mỗi người dùng chỉ được đánh giá 1 lần cho 1 địa điểm. Nếu gửi lần 2 sẽ gặp lỗi `409 Conflict`.
  - Toast: *"Cảm ơn bạn đã gửi đánh giá!"*.
- **Sửa đánh giá (`PATCH /places/:googlePlaceId/reviews/me`)**:
  - Toast: *"Đã cập nhật đánh giá của bạn!"*.
- **Xóa đánh giá (`DELETE /places/:googlePlaceId/reviews/me`)**:
  - Confirm Alert: *"Bạn có chắc chắn muốn xóa đánh giá này không?"*.
  - Toast: *"Đã xóa đánh giá"*.

---

## 10. Tải Lên Tệp Tin & Hình Ảnh (File Upload)

- Gọi `POST /upload?purpose=avatar|trip_cover|review` kèm `multipart/form-data`.
- **Ràng buộc kiểm tra phía Client (trước khi gửi)**:
  1. Dung lượng file: Tối đa 5MB (`file.size <= 5 * 1024 * 1024`).
  2. Định dạng: Chỉ chấp nhận `image/jpeg`, `image/png`, `image/webp`.
  3. Nếu không thỏa mãn: Hiển thị Inline Alert và không gửi request: *"Chỉ chấp nhận file ảnh JPG, PNG, WebP có dung lượng dưới 5MB."*.
- Phản hồi nhận được:
  ```json
  {
    "url": "https://res.cloudinary.com/.../image.webp",
    "publicId": "wego/avatars/user_1_...",
    "format": "webp",
    "bytes": 245120
  }
  ```
- Dùng `url` nhận được để điền vào các API tiếp theo (`PATCH /users/me`, `POST /reviews`...).

---

## 11. Bảng Tra Cứu Toàn Diện Mã Lỗi & Phản Hồi UI (Error & UX Contract)

| Mã lỗi HTTP | Lý do nghiệp vụ | Loại UX phù hợp | Nội dung hiển thị khuyến nghị cho người dùng |
|---|---|---|---|
| **400 Bad Request** | Hết credit tạo chuyến đi | **Paywall Modal** | *"Bạn đã dùng hết lượt tạo chuyến AI. Vui lòng nạp thêm credit để tiếp tục!"* |
| **400 Bad Request** | Hết lượt sửa AI khi chat | **Action Modal** | Tự động mở Modal Quy Đổi: *"Đổi 1 Credit = +5 Lượt sửa AI"* |
| **400 Bad Request** | Ngày kết thúc trước ngày bắt đầu | **Inline Alert** | *"Ngày kết thúc không thể diễn ra trước ngày bắt đầu."* |
| **400 Bad Request** | Xóa ngày khi trip chỉ có 1 ngày | **Tooltip / Alert** | *"Chuyến đi phải có ít nhất 1 ngày lịch trình."* |
| **400 Bad Request** | Xóa lịch sử chat của chuyến đi | **Toast Cảnh báo** | *"Không thể xóa lịch sử chat của chuyến đi — hãy xóa cả chuyến đi nếu muốn dọn dẹp."* |
| **400 Bad Request** | Chủ chuyến đi cố tự rời trip | **Toast Lỗi** | *"Chủ sở hữu không thể tự rời chuyến đi. Hãy xóa chuyến đi nếu bạn muốn kết thúc."* |
| **400 Bad Request** | Gửi quá 10 góp ý chưa duyệt | **Toast Cảnh báo** | *"Bạn đã có 10 góp ý chưa xử lý. Vui lòng chờ chủ chuyến đi xem xét trước khi gửi thêm."* |
| **401 Unauthorized** | Token hết hạn / Chưa đăng nhập | **Auto-Redirect** | Tự động refresh token. Nếu hỏng, chuyển về `/login?redirect=...` + Toast *"Phiên đăng nhập hết hạn"*. |
| **403 Forbidden** | Thành viên bấm tính năng của Owner | **Toast Cảnh báo** | *"Chỉ chủ chuyến đi mới có quyền thực hiện thao tác này."* |
| **404 Not Found** | Chuyến đi, địa điểm không tồn tại | **Page 404 / Toast** | *"Nội dung không tồn tại hoặc đã bị xóa khỏi hệ thống."* |
| **409 Conflict** | Đã đánh giá địa điểm này rồi | **Inline Alert** | *"Bạn đã đánh giá địa điểm này rồi. Vui lòng chọn chỉnh sửa đánh giá cũ."* |
| **409 Conflict** | Email đã được đăng ký | **Inline Alert** | *"Email này đã được sử dụng. Vui lòng dùng email khác hoặc đăng nhập."* |
| **429 Too Many Requests** | Gửi tin nhắn chat / upload quá nhanh | **Toast Cảnh báo** | *"Bạn đang thao tác quá nhanh. Vui lòng thử lại sau vài giây!"* |
| **500 Server Error** | Lỗi nội bộ hệ thống | **Toast Lỗi** | *"Đã có lỗi xảy ra từ máy chủ. Vui lòng thử lại sau ít phút!"* |

---

## 12. Danh Mục Các Hàm API Client Trong Mobile (`src/features/*/api/*.api.ts`)

Trong mobile app, các API client được phân tách theo từng module nghiệp vụ tại `mobile/src/features/<feature>/api/<feature>.api.ts`, dùng chung wrapper `apiFetch` từ `mobile/src/lib/api-client.ts`:

```typescript
// ─── Authentication (`features/auth/api/auth.api.ts`) ───
login(data: LoginDto): Promise<AuthResponse>
register(data: RegisterDto): Promise<AuthResponse>
refreshToken(refreshToken: string): Promise<TokenPairResponse>
logout(refreshToken: string): Promise<void>
forgotPassword(email: string): Promise<{ message: string }>
verifyOtp(data: VerifyOtpDto): Promise<{ resetToken: string }>
resetPassword(data: ResetPasswordDto): Promise<{ message: string }>
googleLogin(idToken: string): Promise<LoginResponse>

// ─── Users & Profile (`features/profile/api/users.api.ts`) ───
getProfile(): Promise<UserProfile>
updateProfile(data: UpdateUserProfileDto): Promise<UserProfile>
getMyFavorites(page?: number, limit?: number): Promise<FavoritesResponse>
getMyReviews(page?: number, limit?: number): Promise<ReviewsResponse>
getMyActivities(limit?: number): Promise<RecentActivitiesResponse>
getTopDestination(): Promise<TopDestinationResponse>

// ─── AI Trip Generation & Core Itinerary (`features/trips/api/trips.api.ts`) ───
getMyTrips(params?: GetMyTripsParams): Promise<TripListResponse>
getTripDetail(tripId: number): Promise<TripDetailResponse>
updateTrip(tripId: number, data: UpdateTripDto): Promise<TripDetailResponse>
deleteTrip(tripId: number): Promise<{ success: boolean; message: string }>
completeTrip(tripId: number): Promise<TripDetailResponse>
generateTrip(data: GenerateTripDto): Promise<GenerateTripResponse>
pollTripStatus(tripId: number): Promise<GenerateTripStatusResponse>
confirmPlan(tripId: number): Promise<TripDetailResponse>

// ─── Itinerary Days Management (`features/trips/api/trips.api.ts`) ───
addDay(tripId: number, title?: string): Promise<TripDetailResponse>
deleteDay(tripId: number, dayId: number): Promise<TripDetailResponse>

// ─── Itinerary Places & AI Mutations (`features/trips/api/trips.api.ts`) ───
addPlace(tripId: number, dayId: number, data: AddTripPlaceDto): Promise<TripDetailResponse>
updatePlace(tripId: number, placeId: number, data: UpdateTripPlaceDto): Promise<TripDetailResponse>
deletePlace(tripId: number, placeId: number): Promise<TripDetailResponse>
reorderPlaces(tripId: number, data: ReorderTripPlaceDto): Promise<TripDetailResponse>
undoTripEdit(tripId: number, messageId: number): Promise<TripDetailResponse>
convertCreditToEdits(tripId: number): Promise<ConvertCreditResponse>
dismissMealWarning(tripId: number, dayId: number, meal: string): Promise<TripDetailResponse>
applyBatchSuggestions(tripId: number, data: ApplyBatchSuggestionsDto): Promise<TripDetailResponse>
applyDayPlan(tripId: number, data: ApplyDayPlanDto): Promise<TripDetailResponse>
applyItineraryProposal(tripId: number, data: ApplyItineraryProposalDto): Promise<TripDetailResponse>

// ─── Trip Collaboration & Invites (`features/trips/api/trips.api.ts`) ───
createInvite(tripId: number): Promise<TripInviteResponse>
previewInvite(token: string): Promise<TripPreviewResponse>
acceptInvite(token: string): Promise<AcceptInviteResponse>
getMembers(tripId: number): Promise<TripMemberItem[]>
removeMember(tripId: number, memberId: number): Promise<void>
leaveTrip(tripId: number): Promise<void>

// ─── Trip Expenses Management (`features/trips/api/trips.api.ts`) ───
getExpenses(tripId: number): Promise<TripExpensesResponse>
createExpense(tripId: number, data: CreateExpenseDto): Promise<TripExpenseItem>
updateExpense(tripId: number, expenseId: number, data: UpdateExpenseDto): Promise<TripExpenseItem>
deleteExpense(tripId: number, expenseId: number): Promise<{ success: boolean; message: string }>

// ─── Trip Suggestions (`features/trips/api/trips.api.ts`) ───
getSuggestions(tripId: number, status?: string): Promise<TripSuggestionItem[]>
createSuggestion(tripId: number, data: CreateTripSuggestionDto): Promise<TripSuggestionItem>
deleteSuggestion(tripId: number, suggestionId: number): Promise<void>
updateSuggestionStatus(tripId: number, suggestionId: number, status: 'APPLIED'|'DISMISSED'): Promise<TripSuggestionItem>

// ─── AI Chat & SSE Streaming (`features/ai/api/ai.api.ts`) ───
getConversations(): Promise<ConversationSummaryItem[]>
createConversation(tripId?: number, title?: string): Promise<ConversationDetailResponse>
getConversation(id: number): Promise<ConversationDetailResponse>
sendMessage(conversationId: number, content: string): Promise<SendMessageResponse>
sendMessageStream(conversationId: number, content: string, onChunk: (text: string) => void): Promise<void>
buildTripDraft(conversationId: number, data: BuildTripDraftDto): Promise<TripDraftResponse>
deleteConversation(id: number): Promise<void>

// ─── Places, Discovery & Reviews (`features/places/api/` & `features/reviews/api/`) ───
searchPlaces(params: SearchPlacesParams): Promise<PlacesSearchResponse>
getDiscovery(destination?: string): Promise<DiscoveryResponse>
getExperiences(destination?: string, category?: string): Promise<ExperienceResponse>
getPlaceDetail(googlePlaceId: string): Promise<PlaceDetailResponse>
toggleFavorite(placeIdentifier: string | number): Promise<{ isFavorited: boolean }>
getReviews(googlePlaceId: string, page?: number, limit?: number): Promise<ReviewListResponse>
getMyReview(googlePlaceId: string): Promise<ReviewItem | null>
createReview(googlePlaceId: string, data: CreateReviewDto): Promise<ReviewItem>
updateMyReview(googlePlaceId: string, data: UpdateReviewDto): Promise<ReviewItem>
deleteMyReview(googlePlaceId: string): Promise<void>

// ─── Community Posts (`features/community/api/community.api.ts`) ───
listPosts(query?: ListCommunityPostsQuery): Promise<CommunityPostListResponse>
getPost(id: number): Promise<CommunityPostDetailResponse>
createPost(data: CreateCommunityPostDto): Promise<CommunityPostResponse>
updatePost(id: number, data: UpdateCommunityPostDto): Promise<CommunityPostResponse>
deletePost(id: number): Promise<void>
clonePostTrip(id: number): Promise<{ tripId: number }>
likePost(id: number): Promise<LikeResponse>
unlikePost(id: number): Promise<LikeResponse>
listComments(postId: number, query?: ListCommentsQuery): Promise<CommentListResponse>
createComment(postId: number, data: CreateCommentDto): Promise<CommentResponse>
deleteComment(postId: number, commentId: number): Promise<void>

// ─── Payments & Packages (`features/payments/api/payments.api.ts`) ───
getPackages(): Promise<TripPackage[]>
createCheckout(tripPackageId: number): Promise<CreatePaymentResponse>
syncPayment(paymentId: number): Promise<PaymentResponse>

// ─── File & Media Upload (`features/upload/api/upload.api.ts`) ───
uploadImage(fileUri: string, purpose?: string): Promise<UploadImageResponse>
uploadMedia(fileUri: string, purpose?: string): Promise<UploadImageResponse>
```
