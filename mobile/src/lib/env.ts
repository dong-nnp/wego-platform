/**
 * Nơi DUY NHẤT đọc biến môi trường ở phía mobile.
 *
 * Expo chỉ nhúng biến có tiền tố `EXPO_PUBLIC_` vào bundle, và thay thế chúng
 * lúc build — nên phải viết `process.env.EXPO_PUBLIC_API_URL` đầy đủ.
 *
 * Lưu ý: `localhost` chỉ đúng khi chạy trên simulator/web. Khi test bằng Expo Go
 * trên điện thoại thật, đổi sang IP LAN của máy dev (vd http://192.168.1.10:3000).
 */
export const env = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
} as const;
