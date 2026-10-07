# web — WeGo Frontend

## Xuất Excel admin

Giao diện, trạng thái và file xuất dùng nhãn tiếng Việt; mã enum gửi lên API giữ
nguyên. ID nội bộ không hiển thị trong bảng, chi tiết và file xuất. Nhật ký quản
trị tìm theo tên/email quản trị viên và lọc theo hành động, loại đối tượng, ngày; không có ô nhập ID.

Phạm vi tìm kiếm FE đã khớp với API admin:

- Người dùng: họ tên hoặc email. BE hiện đã hỗ trợ cả hai.
- Địa điểm: tên hoặc địa chỉ; không tìm theo mã Google Place.
- Báo cáo đóng cửa: tên địa điểm, địa chỉ hoặc email người báo cáo; không tìm mã Google Place.
- Thanh toán: mã giao dịch, họ tên hoặc email người dùng; không tìm ID nội bộ/mã nhà cung cấp.
- Nhật ký quản trị: tên hoặc email quản trị viên; gửi `search` tới `GET /api/v1/admin/audit-logs`.

Các ô tìm kiếm giới hạn 255 ký tự, debounce 350 ms, trim khoảng trắng và bỏ tham số
`search` nếu rỗng. Cache key chứa từ khóa đã chuẩn hóa; đổi từ khóa đưa về trang 1.
API wrapper kiểm tra giới hạn trước khi gửi. Không lọc cục bộ trên một trang vì sẽ bỏ sót
dữ liệu ở các trang khác. Báo cáo đóng cửa hiển thị trực tiếp `reportCount`, `reasonCounts`,
`latestReport` và `latestReportedAt` do BE trả về, chỉ tính các báo cáo khớp bộ lọc (kể cả email).
Trang chi tiết vẫn cho xem toàn bộ các báo cáo của địa điểm theo hợp đồng API riêng.
Không thay đổi BE trong phần tích hợp này. Test: `npm run test:admin-search -w web`.

Chỉ trang **Quản lý thanh toán** có nút **Xuất Excel**. Không có tính năng nhập Excel
hoặc trang nháp nhập dữ liệu. Xuất `.xlsx` cho tất cả các trang thanh toán theo bộ
lọc tại thời điểm bấm nút (100 dòng/request, tối đa 10.000 dòng). Có tiến độ và
nút hủy; chuyển trang sẽ hủy quá trình xuất. Với bộ dữ liệu lớn hơn, thu hẹp bộ lọc.

File có tiêu đề tiếng Việt, bộ lọc Excel và sheet thông tin xuất. Số tiền
được giữ dạng số. Các chuỗi bắt đầu bằng ký tự công thức vẫn là text. Không xuất
token, mật khẩu hoặc snapshot JSON trước/sau của audit log. ExcelJS chỉ được tải
khi cần tạo file. GET phân trang hiện chưa có snapshot nhất quán từ backend;
quá trình xuất báo lỗi nếu tổng số dòng thay đổi hoặc tải thiếu dữ liệu.

Kiểm tra: `npm run test:excel-export -w web`.

## Cache dữ liệu admin

Tổng quan vận hành có hai biểu đồ: cơ cấu tài khoản (đang hoạt động/đã khóa/đã xóa)
và số giao dịch theo sáu trạng thái thanh toán, trên toàn bộ thời gian. Chỉ dùng API GET
admin đã có: `meta.total` của từng bộ lọc trạng thái, `limit=1`; không tải toàn bộ danh sách,
không dựng số liệu mẫu hay suy ra doanh thu. Mỗi biểu đồ có cache, trạng thái tải/lỗi/rỗng
riêng. Không thêm endpoint hoặc thay đổi BE. Test: `npm run test:dashboard-charts -w web`.

`useAdminQuery` dùng Zustand để giữ dữ liệu trong bộ nhớ theo trang, bộ lọc và ID.
Request cùng key được dùng chung, không hủy khi chuyển trang hoặc Strict Mode chạy
cleanup trong dev. Quay lại trang có cache sẽ hiện dữ liệu ngay. Cache được giới hạn
100 key (các request đang chạy không bị loại bỏ).

- Trong 5 phút, cache còn mới nên không gọi GET lại khi quay lại trang.
- Cache quá 5 phút được tải lại ngầm khi mở trang, focus tab hoặc lần kiểm tra mỗi
  phút ở trang đang hiển thị. Dữ liệu cũ vẫn được giữ khi tải hoặc lỗi mạng.
- Mutation admin thành công đánh dấu các cache cũ; trang đang mở tải lại, các trang
  khác tải lại khi truy cập. Nút làm mới/thử lại luôn có thể yêu cầu tải lại.
- Đăng xuất hoặc đăng nhập lại xóa cache và hủy request cũ. Cache không ghi vào
  localStorage: F5 hoặc đóng tab sẽ tải lại dữ liệu.

Thay đổi từ người dùng/admin khác hiện được phát hiện qua GET định kỳ, chưa có
thông báo real-time hoặc endpoint version. Muốn chỉ GET khi có thay đổi cần BE bổ
sung SSE/WebSocket hoặc version/ETag cho từng nhóm dữ liệu.

Kiểm tra cache: `npm run test:admin-cache -w web`.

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
