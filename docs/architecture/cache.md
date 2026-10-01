# Cache Architecture (Places Module)

## 1. Cơ chế SWR (Stale-While-Revalidate)
**Mục tiêu:** Trả kết quả cho người dùng với độ trễ thấp nhất.
- Khi user tìm kiếm hoặc xem địa điểm, nếu có data trong DB, trả về ngay lập tức (không quan tâm data cũ hay mới).
- **Refresh ngầm:** Hệ thống ngầm kiểm tra xem dữ liệu có cũ hơn `CACHE_TTL_MS` (ví dụ 30 ngày). Nếu có, spawn 1 background job để cập nhật lại từ Google API.

## 2. Promise Dedup (Chống Thundering Herd)
**Mục tiêu:** Chặn bão request khi một địa điểm viral.
- Sử dụng `Map<string, Promise>` (`this.fetchPromises` hoặc `this.searchPromises`) để gộp request.
- Nếu 100 user gọi vào cùng 1 địa điểm hoặc 1 từ khoá search tại cùng thời điểm, chỉ đúng 1 request được gửi ra ngoài Google API. 99 user còn lại sẽ `await` ké vào Promise đó.
- **Lưu ý Scale:** Hiện tại đang dùng biến in-memory, chỉ hoạt động trên 1 instance. Nếu chuyển sang Multi-Instance (Microservices/Serverless), phải thiết kế lại dùng **Redis Lock** hoặc Redis Pub/Sub.

## 3. Timeout & Chống Crash
- Mọi background job gọi Google đều bọc qua `Promise.race` ép thời gian tối đa (10 giây).
- Nếu Google treo, cắt đuôi sớm giải phóng request.
- Biến background gốc (`fetchWorker` hoặc `searchWorker`) luôn được gắn sẵn `.catch(err => ...)` nổi để "hứng" lỗi ngầm nếu request xịt *sau* khi timeout, chặn hoàn toàn nguy cơ **Unhandled Promise Rejection** làm sập Node.js.

## 4. Cơ Chế Dọn Dẹp (Eviction)
- Những record không ai truy cập quá 6 tháng (`cleanupStaleRecords`) sẽ bị xoá định kỳ.
- Ngoại trừ các record do admin chủ động thêm vào (`isCurated = true`) sẽ được giữ lại vĩnh viễn.
- Nếu Google trả về `404` (xoá) hoặc trạng thái đóng cửa vĩnh viễn (`CLOSED_PERMANENTLY`), record đó sẽ bị ngưng việc tự động refresh ở các lần xem sau (tiết kiệm API Quota).
