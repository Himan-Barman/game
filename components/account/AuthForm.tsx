'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { Brand } from '@/components/ui';
import { request } from '@/lib/api-client';
import '@/app/account.css';

export type AuthMode='login'|'register'|'forgot-password'|'reset-password'|'verify-email';
const copy: Record<AuthMode,[string,string,string]>={
  login:['Your seat is waiting.','Sign in to keep your matches and your people together.','Sign in'],
  register:['Make yourself at home.','One account for your games, friends, and next good match.','Create account'],
  'forgot-password':['Let’s get you back in.','Enter your email and we’ll send a secure reset link.','Send reset link'],
  'reset-password':['A fresh start.','Choose a new password with at least 12 characters.','Save new password'],
  'verify-email':['One last check.','Confirm your email to unlock friend requests and invitations.','Verify my email'],
};

export default function AuthForm({mode}:{mode:AuthMode}) {
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [token,setToken]=useState('');
  const [configured,setConfigured]=useState<boolean|null>(null);
  useEffect(()=>{
    const value=new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    setToken(value);
    if(value) window.history.replaceState(null,'',window.location.pathname);
    request('config').then(()=>setConfigured(true)).catch(()=>setConfigured(false));
  },[]);
  const submit=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setError('');setBusy(true);
    const form=new FormData(event.currentTarget);
    const data=Object.fromEntries(form.entries());
    try {
      await request(mode,{...data,token});
      if(mode==='register' || mode==='login') window.location.assign('/profile');
      else setMessage(mode==='forgot-password' ? 'If an account uses this address, a reset link is on its way.' : mode==='verify-email' ? 'Your email is verified. You’re ready to play.' : 'Password updated. Sign in with your new password.');
    } catch(error) {setError((error as Error).message);} finally {setBusy(false);}
  };
  return <div className="account-page auth-page">
    <header className="account-top container"><Brand/><Link href="/"><ArrowLeft size={16}/> Back to play</Link></header>
    <main className="auth-layout container"><section className="auth-intro"><span className="home-kicker">YOUR BRO PLAY ACCOUNT</span><h1>Good games.<br/>Better company.</h1><p>A familiar board and a few familiar faces. That’s all a game night needs.</p><div className="auth-board-mark" aria-hidden="true"><i/><i/><i/><i/></div><span className="auth-footnote"><ShieldCheck size={16}/> Secure account sign-in.</span></section>
      <section className="auth-card"><span className="account-kicker">{mode==='register' ? 'JOIN THE TABLE' : 'WELCOME BACK'}</span><h2>{copy[mode][0]}</h2><p>{copy[mode][1]}</p>
        {configured===false && <p className="account-notice" role="status">Accounts are temporarily unavailable. You can still <Link href="/play/ludo?mode=computer">play as a guest</Link>.</p>}
        {message ? <div className="account-success" role="status"><Check size={22}/><p>{message}</p><Link className="ui-button ui-button--primary" href={mode==='verify-email'?'/profile':'/login'}>Continue <ArrowRight size={16}/></Link></div> : <form onSubmit={submit} className="account-form">
          {mode==='register' && <><label>Display name<input className="ui-input" name="name" autoComplete="name" maxLength={24} required placeholder="What should we call you?"/></label><label>Username<input className="ui-input" name="username" aria-label="Username" autoComplete="username" pattern="[a-z0-9_]{3,24}" minLength={3} maxLength={24} required placeholder="your_name"/><small>3–24 lowercase letters, numbers, or underscores.</small></label></>}
          {['register','login','forgot-password'].includes(mode) && <label>Email<input className="ui-input" type="email" name="email" autoComplete="email" maxLength={254} required placeholder="you@example.com"/></label>}
          {['register','login','reset-password'].includes(mode) && <label>Password<input className="ui-input" type="password" name="password" aria-label="Password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?1:12} maxLength={128} required/>{mode!=='login' && <small>At least 12 characters. A memorable phrase works well.</small>}</label>}
          {mode==='login' && <Link className="account-text-link" href="/forgot-password">Forgot password?</Link>}
          {error && <p className="ui-error" role="alert">{error}</p>}
          <button className="ui-button ui-button--primary" disabled={busy || configured===false || (['reset-password','verify-email'].includes(mode) && !token)}>{busy?'Please wait…':copy[mode][2]} <ArrowRight size={16}/></button>
          {['reset-password','verify-email'].includes(mode) && !token && <p className="account-notice">Open the link from your email to continue.</p>}
        </form>}
        <div className="auth-switch">{mode==='login'?<>New around here? <Link href="/register">Create an account</Link></>:<Link href="/login">Back to sign in</Link>}</div>
      </section></main>
  </div>;
}
