/**
 * Nơi DUY NHẤT đọc biến môi trường ở phía mobile.
 *
 * Expo chỉ nhúng biến có tiền tố `EXPO_PUBLIC_` vào bundle, và thay thế chúng
 * lúc build — nên phải viết `process.env.EXPO_PUBLIC_API_URL` đầy đủ.
 *
 * Lưu ý: `localhost` chỉ đúng khi chạy trên simulator/web. Khi test bằng Expo Go
 * trên điện thoại thật, đổi sang IP LAN của máy dev (vd http://192.168.1.10:3000).
 */
const rawApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

if (!rawApiUrl) {
  console.warn(
    '[ENV] Chưa cấu hình EXPO_PUBLIC_API_URL trong file .env! Đang dùng fallback: https://wego-platform-deploy.onrender.com',
  );
}

export const env = {
  apiUrl: (rawApiUrl || 'https://wego-platform-deploy.onrender.com').replace(/\/+$/, ''),
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '',
} as const;
