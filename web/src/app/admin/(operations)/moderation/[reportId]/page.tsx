import { ModerationDetailScreen } from '@/features/admin/screens/moderation-detail-screen';

export default async function AdminModerationDetailPage({
  params,
}: PageProps<'/admin/moderation/[reportId]'>) {
  const { reportId } = await params;
  return <ModerationDetailScreen reportId={Number(reportId)} />;
}
