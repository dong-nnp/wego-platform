import { redirect } from 'next/navigation';

export default function RemovedSectionPage() {
  redirect('/admin/statistics');
}
