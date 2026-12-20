import { redirect } from 'next/navigation';
import { signedInUser } from '@/lib/server-session';
import ConversationPage from '@/components/account/ConversationPage';

export default async function Page({params}:{params:Promise<{user:string}>}) {
  const currentUser=await signedInUser();
  if(!currentUser) redirect('/');
  const {user}=await params;
  return <ConversationPage userId={user} currentUserId={currentUser.id}/>;
}
