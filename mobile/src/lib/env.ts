/**
 * Nơi DUY NHẤT đọc biến môi trường ở phía mobile.
 *
 * Expo chỉ nhúng biến có tiền tố `EXPO_PUBLIC_` vào bundle, và thay thế chúng
 * lúc build — nên phải viết `process.env.EXPO_PUBLIC_API_URL` đầy đủ.
 *
 * Lưu ý: `localhost` chỉ đúng khi chạy trên simulator/web. Khi test bằng Expo Go
 * trên điện thoại thật, đổi sang IP LAN của máy dev (vd http://192.168.1.10:3000).
 */
const apiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiUrl) {
  console.warn(
    '[ENV] ⚠️ Chưa cấu hình EXPO_PUBLIC_API_URL trong file .env! Đang dùng fallback: http://localhost:3000',
  );
} else {
  console.log(`[ENV] 🌐 Đã tải API_URL từ .env: ${apiUrl}`);
}

export const env = {
  apiUrl: apiUrl || 'http://localhost:3000',
} as const;
