import { PlaceDetailScreen } from '@/features/admin/screens/place-detail-screen';

export default async function AdminPlaceDetailPage({
  params,
}: PageProps<'/admin/places/[placeCacheId]'>) {
  const { placeCacheId } = await params;
  return <PlaceDetailScreen placeCacheId={Number(placeCacheId)} />;
}
