import type { Metadata } from 'next';
import { ToastProvider } from '@/components/ui/Toast';

import './globals.css';

export const metadata: Metadata = {
  title: 'WeGo Admin Operations',
  description: 'Cổng điều hành nội bộ nền tảng du lịch WeGo',
  icons: {
    icon: [
      { url: '/favicon.ico?v=wego-w-2', sizes: '16x16 32x32 48x48', type: 'image/x-icon' },
      { url: '/admin/images/favicon.png?v=wego-w-2', type: 'image/png', sizes: '64x64' },
    ],
    shortcut: '/favicon.ico?v=wego-w-2',
    apple: '/admin/images/favicon.png?v=wego-w-2',
  },
};

// `LayoutProps` là type toàn cục Next sinh ra trong `.next/types`. Trên máy vừa
// clone về (chưa có .next) thì type này chưa tồn tại — nên script `type-check`
// chạy `next typegen` trước khi gọi tsc.
export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
