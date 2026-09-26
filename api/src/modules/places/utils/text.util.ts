/**
 * Bỏ dấu tiếng Việt + lowercase, dùng để tạo cột searchText.
 * "Hồ Hoàn Kiếm" → "ho hoan kiem"
 */
export function stripDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // bỏ dấu thanh (sắc, huyền, hỏi, ngã, nặng)
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}
