export const formatVnd = (value: number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);

export const formatDateTime = (value: string | null) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
};

export const formatDate = (value: string | null) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
};

export const relativeTime = (value: string | null) => {
  if (!value) return 'Chưa đồng bộ';
  const deltaMinutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60_000));
  if (deltaMinutes < 60) return `${deltaMinutes} phút trước`;
  const hours = Math.round(deltaMinutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.round(hours / 24)} ngày trước`;
};

export const initials = (name: string) =>
  name
    .split(' ')
    .slice(-2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
