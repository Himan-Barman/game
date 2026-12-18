import AccountPage from '@/components/account/AccountPage';
import { signedInUser } from '@/lib/server-session';
import { redirect } from 'next/navigation';

export default async function Page() {
  if (!await signedInUser()) redirect('/');
  return <AccountPage section="chats" />;
}
