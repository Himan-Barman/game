import AccountPage from '@/components/account/AccountPage';
import { signedInUser } from '@/lib/server-session';
import { redirect } from 'next/navigation';

export default async function Page({searchParams}:{searchParams:Promise<{user?:string}>}) {
  if (!await signedInUser()) redirect('/');
  const {user}=await searchParams;
  if(user) redirect('/chats/'+encodeURIComponent(user));
  return <AccountPage section="chats" />;
}
