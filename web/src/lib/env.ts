/**
 * Nơi DUY NHẤT đọc biến môi trường ở phía web.
 *
 * Next chỉ đưa biến có tiền tố `NEXT_PUBLIC_` xuống browser, và thay thế chúng
 * lúc build — nên phải viết `process.env.NEXT_PUBLIC_API_URL` đầy đủ, không
 * được truy cập động kiểu `process.env[key]`.
 */
export const env = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000',
} as const;
