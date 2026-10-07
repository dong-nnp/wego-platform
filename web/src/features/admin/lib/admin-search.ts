export const ADMIN_SEARCH_MAX_LENGTH = 255;

export function normalizeAdminSearch(value?: string): string | undefined {
  const search = value?.trim();
  if (!search) return undefined;
  if (search.length > ADMIN_SEARCH_MAX_LENGTH) {
    throw new Error(`Từ khóa tìm kiếm tối đa ${ADMIN_SEARCH_MAX_LENGTH} ký tự.`);
  }
  return search;
}
