import { AdminShell } from '@/components/admin';
import { AdminAuthGuard } from '@/features/admin/auth/admin-auth-guard';

export default function AdminOperationsLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthGuard>
      <AdminShell>{children}</AdminShell>
    </AdminAuthGuard>
  );
}
