import type { Metadata } from 'next';
import { ToastProvider } from '@/components/ui/Toast';

import './globals.css';

export const metadata: Metadata = {
  title: 'WeGo',
  description: 'WeGo platform — web',
};

// `LayoutProps` là type toàn cục Next sinh ra trong `.next/types`. Trên máy vừa
// clone về (chưa có .next) thì type này chưa tồn tại — nên script `type-check`
// chạy `next typegen` trước khi gọi tsc.
export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

