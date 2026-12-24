import { signedInUser } from '@/lib/server-session';
import type { Mode } from '@/lib/game-types';
import PlayClient from './play-client';

export default async function PlayPage({ searchParams }: { searchParams: Promise<{mode?: string | string[]; room?: string | string[]}> }) {
  const [query, user] = await Promise.all([searchParams, signedInUser()]);
  const inviteCode = typeof query.room === 'string' && /^(?:\d{6}|[a-f\d]{10})$/i.test(query.room) ? query.room.toUpperCase() : '';
  const mode: Mode = inviteCode ? 'private' : query.mode === 'local' || query.mode === 'online' || query.mode === 'private' ? query.mode : 'computer';
  const profile = user ? { name: user.display_name, username: user.username, avatar: user.avatar } : null;
  return <PlayClient key={`${mode}:${inviteCode}`} mode={mode} inviteCode={inviteCode} profile={profile}/>;
}
