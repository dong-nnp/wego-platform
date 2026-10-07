import { ApiError } from '@/lib/api-client';

export function adminErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Bạn không có quyền thực hiện thao tác này.';
    if (error.status === 404) return 'Dữ liệu không tồn tại hoặc đã bị xóa.';
    if (error.status === 409) return error.message || 'Dữ liệu đã thay đổi, vui lòng tải lại.';
    if (error.status === 422) return error.message || 'Dữ liệu không đáp ứng điều kiện nghiệp vụ.';
    return error.message;
  }
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.';
  }
  if (error instanceof TypeError) {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra API và thử lại.';
  }
  return error instanceof Error ? error.message : 'Không thể kết nối đến máy chủ.';
}
