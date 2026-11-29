# web — WeGo Frontend

## Xuất Excel admin

Giao diện, trạng thái và file xuất dùng nhãn tiếng Việt; mã enum gửi lên API giữ
nguyên. ID nội bộ không hiển thị trong bảng, chi tiết và file xuất. Nhật ký quản
trị tìm theo tên/email quản trị viên và lọc theo hành động, loại đối tượng, ngày; không có ô nhập ID.

Phạm vi tìm kiếm FE đã khớp với API admin:

- Người dùng: họ tên hoặc email. BE hiện đã hỗ trợ cả hai.
- Địa điểm: tên hoặc địa chỉ; không tìm theo mã Google Place.
- Thanh toán: mã giao dịch, họ tên hoặc email người dùng; không tìm ID nội bộ/mã nhà cung cấp.
- Nhật ký quản trị: tên hoặc email quản trị viên; gửi `search` tới `GET /api/v1/admin/audit-logs`.

Các ô tìm kiếm giới hạn 255 ký tự, debounce 350 ms, trim khoảng trắng và bỏ tham số
`search` nếu rỗng. Cache key chứa từ khóa đã chuẩn hóa; đổi từ khóa đưa về trang 1.
API wrapper kiểm tra giới hạn trước khi gửi. Không lọc cục bộ trên một trang vì sẽ bỏ sót
dữ liệu ở các trang khác.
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

- Dashboard luôn gọi GET mới mỗi lần mở, gồm các ô tổng quan và hai biểu đồ. Bấm lại Tổng quan khi đang ở dashboard cũng cập nhật ba nhóm số liệu này. Dữ liệu cũ được giữ trong lúc tải.
- Các trang khác giữ cache 5 phút khi quay lại; nút Làm mới ở đầu trang tải lại dữ liệu theo bộ lọc/trang hiện tại ngay cả khi cache còn mới. Thống kê vẫn có cache server GA4 60 giây.
- Trong 5 phút, cache còn mới nên các trang còn lại không gọi GET lại khi quay lại trang.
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

## Thống kê nguồn truy cập landing page (GA4)

Menu **Thống kê** tại /admin/statistics thay cho Kiểm duyệt nội dung và Báo cáo đóng cửa.
Các URL cũ chuyển về Thống kê; dữ liệu và API NestJS được giữ nguyên.
Trang Tổng quan bỏ hai ô báo cáo; chi tiết địa điểm bỏ hộp báo cáo đóng cửa.

Website đo: https://wego-platform.vercel.app/. Landing page được nhóm deploy từ repo khác;
code trong landing-page/ ở monorepo này là bộ mẫu/tracker bàn giao, không tự thay site live.
Không gắn tracker vào layout admin. Khi thiếu cấu hình, trang hiển thị chưa kết nối GA4 và
vẫn tạo được link UTM; không dùng dữ liệu mẫu.

### Thiết lập

1. Tạo GA4 Property và Web stream cho domain landing page. Nên đặt múi giờ Property là
   Asia/Ho_Chi_Minh. Lấy Measurement ID dạng G-... để điền vào analytics-config.js ở repo landing.
2. Bật Google Analytics Data API trong Google Cloud. Tạo service account, cấp quyền Viewer
   cho email của nó tại GA4 Property (không chỉ cấp IAM của Google Cloud).
3. Copy web/.env.example thành web/.env.local hoặc khai báo trên nơi deploy admin:
   GA4_PROPERTY_ID (số), GA4_CLIENT_EMAIL và GA4_PRIVATE_KEY. Khóa riêng nằm ở server;
   không thêm NEXT_PUBLIC_ hoặc commit khóa. Measurement ID và Property ID là hai giá trị khác nhau.
4. Nhóm landing copy landing-page/analytics-config.js và analytics.js, rồi thêm hai thẻ script
   defer theo thứ tự config trước tracker vào head. Gắn data-wego-apk lên thẻ a dẫn tới APK thật.
   ID apkLink hoặc URL có đuôi .apk cũng được nhận diện. Nút chỉ nhảy tới #download/chưa có link
   tải không phát sự kiện. Script bỏ qua localhost, HTTP, trang admin và tùy chọn không theo dõi.
5. Redeploy cả hai repo sau khi cấu hình. Kiểm tra Realtime/DebugView, page_view và
   apk_download_click; báo cáo Data API có thể trễ hơn Realtime. Không tự đánh dấu bấm tải là cài app.

Ví dụ link chia sẻ:

- Facebook: https://wego-platform.vercel.app/?utm_source=facebook&utm_medium=social&utm_campaign=wego_launch&utm_content=page_post
- TikTok: https://wego-platform.vercel.app/?utm_source=tiktok&utm_medium=social&utm_campaign=wego_launch&utm_content=bio

Endpoint Next **GET /api/admin/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD** dùng Node runtime.
Mỗi request phải gửi bearer token, được server xác minh qua BE /api/v1/admin/me trước khi đọc
cấu hình/cache/Google. Chỉ ADMIN đang ACTIVE; client dùng cùng luồng refresh token với admin.
Môi trường deploy cần hỗ trợ Next server routes, không dùng static export cho admin.

Báo cáo giới hạn 90 ngày, chỉ lọc hostname landing page và bỏ /admin. Nguồn dùng
sessionSource/sessionMedium/sessionCampaignName, sự kiện tải dùng eventCount của
apk_download_click. Chỉ số totalUsers lấy từ báo cáo tổng, không cộng người dùng từng nhóm.
Số phiên, lượt xem và lượt bấm tải khác nhau. Giữ nhóm trực tiếp/không xác định/khác; link
chuyển tiếp vẫn giữ UTM nguồn ban đầu. Không đo cài đặt hay người đăng ký trong đợt này.

Cache server 60 giây, dedup request cùng khoảng ngày, tối đa 4 truy vấn Google đang chạy
và 30 mục cache; cache admin trong browser vẫn theo chính sách 5 phút. Không cache lỗi.
API trả private/no-store và luôn xác minh quyền ngay cả khi đã có dữ liệu cache. Không bật
share URL công khai, không gửi khóa hoặc raw lỗi Google về browser. Báo cáo có cảnh báo khi
Google áp dụng threshold/sampling; vượt giới hạn 10.000 dòng thì yêu cầu thu hẹp ngày.

Kiểm tra: npm run test:analytics -w web, npm run type-check -w web, npm run lint -w web,
npm run build -w web. Tài liệu chi tiết và tiến độ cục bộ: docs/admin/UTM_ANALYTICS_PLAN.md.
