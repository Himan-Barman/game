import AuthForm from '@/components/account/AuthForm';
import { signedInUser } from '@/lib/server-session';
import { redirect } from 'next/navigation';
export default async function Page() { if (await signedInUser()) redirect('/home'); return <AuthForm mode='register'/>; }
