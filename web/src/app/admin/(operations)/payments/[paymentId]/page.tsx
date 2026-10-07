import { PaymentDetailScreen } from '@/features/admin/screens/payment-detail-screen';

export default async function AdminPaymentDetailPage({
  params,
}: PageProps<'/admin/payments/[paymentId]'>) {
  const { paymentId } = await params;
  return <PaymentDetailScreen paymentId={Number(paymentId)} />;
}
