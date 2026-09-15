/**
 * Nơi DUY NHẤT đọc biến môi trường ở phía web.
 *
 * Next chỉ đưa biến có tiền tố `NEXT_PUBLIC_` xuống browser, và thay thế chúng
 * lúc build — nên phải viết `process.env.NEXT_PUBLIC_API_URL` đầy đủ, không
 * được truy cập động kiểu `process.env[key]`.
 */
const apiUrl = process.env.NEXT_PUBLIC_API_URL;

if (!apiUrl && typeof window !== 'undefined') {
  console.warn(
    '[ENV] ⚠️ Chưa cấu hình NEXT_PUBLIC_API_URL trong file .env! Đang dùng fallback: http://localhost:3000',
  );
}

export const env = {
  apiUrl: apiUrl || 'http://localhost:3000',
} as const;
