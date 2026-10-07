import { UserDetailScreen } from '@/features/admin/screens/user-detail-screen';

export default async function AdminUserDetailPage({ params }: PageProps<'/admin/users/[userId]'>) {
  const { userId } = await params;
  return <UserDetailScreen userId={Number(userId)} />;
}
