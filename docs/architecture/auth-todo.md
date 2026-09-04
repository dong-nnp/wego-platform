# Known Gaps & Authentication TODOs

## 1. Auth Guard (Chưa hoàn thiện)
Hệ thống hiện tại chưa tích hợp đầy đủ JWT/Session Auth, dẫn đến một số route tiềm ẩn rủi ro về quyền truy cập:

- **Các API thêm sửa xoá data:** (Ví dụ upload ảnh `/places/:id/photos`, hay report lỗi `/places/:id/report`) đang dùng User ID bằng cách cho client tự truyền lên (`@Body('userId')` hoặc `@Query('userId')`).
- **Các API Admin:** (Ví dụ `/places/cleanup` hay `/places/force-refresh`) chưa có Middleware kiểm tra Role Admin. 

## 2. Kế hoạch sửa đổi khi ghép Auth
- Toàn bộ các API cần danh tính user phải đọc `req.user.id` thông qua AuthGuard / `@CurrentUser()`, cấm việc lấy từ `Body` hay `Query`.
- Các Route dọn rác/Refresh nóng cần được bọc bởi `RolesGuard(Role.ADMIN)`.
