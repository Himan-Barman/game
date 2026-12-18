import { createHash, randomBytes, randomUUID, randomInt } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import type { Database, Sql } from './database';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export type Account = { id: string; username: string; email: string; verified_at: string | null; role: 'player'|'admin'; display_name: string; avatar: string; bio: string };
export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
// @node-rs/argon2 exports Algorithm as an ambient const enum (Argon2id = 2).
const passwordOptions = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 };
export const passwordHash = (value: string) => hash(value, passwordOptions);
export type Mailer = (email: string, purpose: 'verify'|'reset', token: string) => Promise<void>;

export class Accounts {
  private dummyHash = passwordHash(randomBytes(32).toString('hex'));
  constructor(public db: Database, private mailer: Mailer, public mailEnabled: boolean) {}

  async rate(key: string, limit: number, seconds: number) {
    const { rows } = await this.db.query(`INSERT INTO rate_limits(key,hits,expires_at)
      VALUES($1,1,now()+$2*interval '1 second') ON CONFLICT(key) DO UPDATE SET
      hits=CASE WHEN rate_limits.expires_at<now() THEN 1 ELSE rate_limits.hits+1 END,
      expires_at=CASE WHEN rate_limits.expires_at<now() THEN now()+$2*interval '1 second' ELSE rate_limits.expires_at END
      RETURNING hits`, [key, seconds]);
    if (rows[0].hits > limit) throw new HttpError(429,'Too many attempts. Please try again later.');
  }

  async register(email: string, username: string, password: string, name: string) {
    const id = randomUUID();
    const digest = await passwordHash(password);
    try {
      await this.db.transaction(async sql => {
        await sql.query('INSERT INTO users(id,username,email,password_hash) VALUES($1,$2,$3,$4)',[id,username,email,digest]);
        await sql.query('INSERT INTO profiles(user_id,display_name) VALUES($1,$2)',[id,name]);
        await sql.query('INSERT INTO preferences(user_id) VALUES($1)',[id]);
      });
    } catch (error) {
      if ((error as {code?:string}).code === '23505') throw new HttpError(409,'That email or username is unavailable.');
      throw error;
    }
    const session = await this.newSession(id);
    let verificationSent = false;
    if (this.mailEnabled) {
      try { await this.sendOtp(id,email); verificationSent = true; }
      catch { /* Account remains usable and verification can be retried. */ }
    }
    return { session, verificationSent };
  }

  async login(email: string, password: string) {
    const {rows} = await this.db.query('SELECT id,password_hash,suspended FROM users WHERE email=$1',[email]);
    const user = rows[0];
    const valid = await verify(user?.password_hash ?? await this.dummyHash,password);
    if (!user || !valid || user.suspended) throw new HttpError(401,'Email or password is incorrect, or this account is unavailable.');
    return this.newSession(user.id);
  }

  async newSession(id: string, sql: Sql = this.db) {
    const token = randomBytes(32).toString('base64url');
    await sql.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '30 days')",[tokenHash(token),id]);
    return token;
  }

  async session(token?: string): Promise<Account | null> {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const {rows} = await this.db.query<Account>(`SELECT u.id,u.username,u.email,u.verified_at,u.role,p.display_name,p.avatar,p.bio
      FROM sessions s JOIN users u ON u.id=s.user_id JOIN profiles p ON p.user_id=u.id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND NOT u.suspended`,[tokenHash(token)]);
    return rows[0] ?? null;
  }

  async sendToken(id: string, email: string, purpose: 'verify'|'reset') {
    if (!this.mailEnabled) throw new HttpError(503,'Email delivery is not configured yet.');
    await this.rate(`mail:${id}:${purpose}`,3,900);
    const token = randomBytes(32).toString('base64url');
    await this.db.query(`INSERT INTO account_tokens(token_hash,user_id,purpose,expires_at) VALUES($1,$2,$3,now()+interval '30 minutes')
      ON CONFLICT(user_id,purpose) DO UPDATE SET token_hash=excluded.token_hash, expires_at=excluded.expires_at`,[tokenHash(token),id,purpose]);
    await this.mailer(email,purpose,token);
  }

  async sendOtp(id: string, email: string) {
    if (!this.mailEnabled) throw new HttpError(503,'Email delivery is not configured yet.');
    await this.rate(`mail:${id}:verify`,3,900);
    const code=String(randomInt(0,1_000_000)).padStart(6,'0');
    const digest=await passwordHash(code);
    await this.db.query(`INSERT INTO email_otps(user_id,code_hash,expires_at) VALUES($1,$2,now()+interval '10 minutes')
      ON CONFLICT(user_id) DO UPDATE SET code_hash=excluded.code_hash,attempts=0,expires_at=excluded.expires_at`,[id,digest]);
    await this.mailer(email,'verify',code);
  }

  async verifyOtp(id: string, code: string) {
    await this.rate(`otp:${id}`,10,900);
    await this.db.transaction(async sql=>{
      const {rows}=await sql.query('SELECT code_hash,attempts,expires_at FROM email_otps WHERE user_id=$1 FOR UPDATE',[id]);
      const challenge=rows[0];
      if (!challenge || new Date(challenge.expires_at).getTime()<=Date.now() || challenge.attempts>=5) throw new HttpError(400,'This code has expired. Request a new one.');
      if (!await verify(challenge.code_hash,code)) {
        await sql.query('UPDATE email_otps SET attempts=attempts+1 WHERE user_id=$1',[id]);
        // Throw outside the transaction so the failed attempt remains committed.
        return false;
      }
      await sql.query('UPDATE users SET verified_at=now() WHERE id=$1',[id]);
      await sql.query('DELETE FROM email_otps WHERE user_id=$1',[id]);
      return true;
    }).then(valid=>{if(!valid)throw new HttpError(400,'The code is incorrect.');});
  }

  async forgot(email: string) {
    if (!this.mailEnabled) throw new HttpError(503,'Email delivery is not configured yet.');
    const {rows} = await this.db.query('SELECT id FROM users WHERE email=$1 AND NOT suspended',[email]);
    if (rows[0]) {
      try { await this.sendToken(rows[0].id,email,'reset'); }
      catch { /* Do not reveal whether the address has an account. */ }
    }
  }

  async consumeToken(token: string, purpose: 'verify'|'reset', password?: string) {
    const digest = purpose === 'reset' && password ? await passwordHash(password) : null;
    return this.db.transaction(async sql => {
      const {rows} = await sql.query(`DELETE FROM account_tokens WHERE token_hash=$1 AND purpose=$2 AND expires_at>now() RETURNING user_id`,[tokenHash(token),purpose]);
      if (!rows[0]) throw new HttpError(400,'This link has expired or has already been used.');
      const id = rows[0].user_id;
      if (purpose === 'verify') await sql.query('UPDATE users SET verified_at=now() WHERE id=$1',[id]);
      else {
        if (!digest) throw new HttpError(400,'A new password is required.');
        await sql.query('UPDATE users SET password_hash=$1 WHERE id=$2',[digest,id]);
        await sql.query('DELETE FROM sessions WHERE user_id=$1',[id]);
      }
    });
  }

  async checkPassword(id: string, password: string, sql: Sql = this.db) {
    const {rows} = await sql.query('SELECT password_hash FROM users WHERE id=$1',[id]);
    if (!rows[0] || !await verify(rows[0].password_hash,password)) throw new HttpError(401,'Your current password is incorrect.');
  }

  async changePassword(id: string, current: string, password: string) {
    const digest = await passwordHash(password);
    return this.db.transaction(async sql => {
      await sql.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[id]);
      await this.checkPassword(id,current,sql);
      await sql.query('UPDATE users SET password_hash=$1 WHERE id=$2',[digest,id]);
      await sql.query('DELETE FROM sessions WHERE user_id=$1',[id]);
      await sql.query("DELETE FROM account_tokens WHERE user_id=$1 AND purpose='reset'",[id]);
      return this.newSession(id,sql);
    });
  }
}

export function resendMailer(origin: string): Mailer {
  return async (email,purpose,token) => {
    const code=purpose==='verify' && /^\d{6}$/.test(token);
    const url = `${origin}/${purpose === 'verify' ? 'verify-email' : 'reset-password'}#token=${token}`;
    const response = await fetch('https://api.resend.com/emails',{
      method: 'POST',
      headers: {Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},
      body: JSON.stringify({from:process.env.RESEND_FROM,to:email,subject:purpose === 'verify' ? 'Your Bro Play verification code' : 'Reset your Bro Play password',text:code ? `Your Bro Play code is ${token}. It expires in 10 minutes. If you did not request it, ignore this email.` : `${purpose === 'verify' ? 'Verify your email' : 'Choose a new password'}: ${url}\n\nThis link expires in 30 minutes. If you did not request it, ignore this email.`}),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Email delivery failed');
  };
}
