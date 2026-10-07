import { ClosureReportDetailScreen } from '@/features/admin/screens/closure-report-detail-screen';

export default async function AdminClosureReportDetailPage({
  params,
}: PageProps<'/admin/closure-reports/[reportId]'>) {
  const { reportId } = await params;
  return <ClosureReportDetailScreen reportId={Number(reportId)} />;
}
