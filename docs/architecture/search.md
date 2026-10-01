# Search Architecture & Không dấu

## 1. Cơ chế tìm kiếm không dấu
**Mục tiêu:** `"kiem"` hay `"kiếm"` đều tìm ra `"Hồ Hoàn Kiếm"` mà không phụ thuộc vào Postgres Extension đặc biệt.

- **Giải pháp:** Sử dụng cột `searchText` (chứa tên + địa chỉ đã loại bỏ toàn bộ dấu).
- **Hàm xử lý:** `stripDiacritics(text)` chuẩn hoá (lowercase, remove dấu).
- **Lý do KHÔNG dùng `unaccent()` của Postgres:** Hàm `unaccent` mang tính `STABLE` chứ không phải `IMMUTABLE`, nên không tạo Index trực tiếp trên Expression được. Tính portable cũng kém vì không phải hạ tầng nào cũng bật extension này. Xử lý chuẩn hoá ở tầng Backend an toàn hơn.

## 2. Trigram Index (GIN)
- Khác với tìm kiếm không dấu (do Backend lo), tìm kiếm substring (từ khoá nằm giữa câu) trên cột `searchText` được xử lý thông qua **GIN Index**.
- Extension `pg_trgm` cung cấp `gin_trgm_ops`, tăng tốc triệt để cho các câu lệnh `ILIKE '%kiem%'`.

## 3. Quy trình Backfill
Khi thêm tính năng tìm kiếm mới (hoặc đổi chuẩn của `searchText`), toàn bộ data cũ sẽ bị `null` ở cột `searchText` và biến mất khỏi kết quả tìm kiếm.
- Luôn phải chạy script backfill (như `scripts/backfill-search-text.ts`) ngay sau khi push/migrate schema.
