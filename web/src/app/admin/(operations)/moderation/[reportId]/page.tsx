import { redirect } from 'next/navigation';

export default function ModerationDetailRedirectPage() {
  redirect('/admin/dashboard');
}
