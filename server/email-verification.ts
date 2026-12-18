import { randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { buildEmail } from './email-template';

type Challenge = { email: string; digest: Buffer; expires: number; attempts: number };
const digest = (input: string) => createHash('sha256').update(input).digest();

export class EmailVerification {
  private pending = new Map<string, Challenge>();
  private deliveries: { email: string; guest: string; time: number }[] = [];

  constructor(private deliver: (email: string, code: string) => Promise<void>) {}

  async request(guest: string, email: string) {
    const now = Date.now();
    this.deliveries = this.deliveries.filter(item => now - item.time < 3600000);
    const recent = this.deliveries.filter(item => item.email === email || item.guest === guest);
    if (this.deliveries.length >= 60 || recent.length >= 3 || recent.some(item => now - item.time < 60000)) {
      throw new Error('Please wait before requesting another code.');
    }
    for (const [id, item] of this.pending) if (item.expires <= now) this.pending.delete(id);
    this.deliveries.push({ email, guest, time: now });
    const code = String(randomInt(100000, 1000000));
    this.pending.delete(guest);
    await this.deliver(email, code);
    this.pending.set(guest, { email, digest: digest(code), expires: now + 600000, attempts: 0 });
  }

  confirm(guest: string, code: string) {
    const item = this.pending.get(guest);
    if (item && item.expires > Date.now() && ++item.attempts <= 5 && timingSafeEqual(item.digest, digest(code))) {
      this.pending.delete(guest);
      return item.email;
    }
    if (item && (item.attempts >= 5 || item.expires <= Date.now())) this.pending.delete(guest);
    throw new Error('Invalid or expired code.');
  }
}

export async function sendVerification(email: string, code: string) {
  const message=buildEmail('verify',process.env.ALLOWED_ORIGIN ?? 'http://localhost:3000',code);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.RESEND_FROM, to: [email], ...message }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Email delivery is unavailable. Try again later.');
}
