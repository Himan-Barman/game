import { cookies } from 'next/headers';

export async function signedInUser(): Promise<any | null> {
  const token = (await cookies()).get('broplay_session')?.value;
  if (!token) return null;
  try {
    const base = process.env.GAME_INTERNAL_URL ?? (process.env.NODE_ENV === 'production' ? 'http://game:2567' : 'http://127.0.0.1:2567');
    const response = await fetch(`${base}/api/me`, {
      headers: { Cookie: `broplay_session=${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    return response.ok ? (await response.json()).user ?? null : null;
  } catch {
    return null;
  }
}
