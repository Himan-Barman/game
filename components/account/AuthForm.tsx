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
  'verify-email':['Check your inbox.','Enter the six-digit code we sent to your email.','Verify email'],
};

export default function AuthForm({mode}:{mode:AuthMode}) {
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [token,setToken]=useState('');
  const [configured,setConfigured]=useState<boolean|null>(null);
  const [emailEnabled,setEmailEnabled]=useState(false);
  const [passwordValue,setPasswordValue]=useState('');
  const [confirmValue,setConfirmValue]=useState('');
  const [registerStep,setRegisterStep]=useState<0|1>(0);
  const [registration,setRegistration]=useState<Record<string,string>>({});
  useEffect(()=>{
    const value=new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    setToken(value);
    if(value) window.history.replaceState(null,'',window.location.pathname);
    request<{email:boolean}>('config').then(config=>{setConfigured(true);setEmailEnabled(config.email);}).catch(()=>setConfigured(false));
  },[]);
  const submit=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setError('');setBusy(true);
    const form=new FormData(event.currentTarget);
    const data=Object.fromEntries(form.entries());
    try {
      if(mode==='register' && registerStep===0) {
        setRegistration(data as Record<string,string>);
        setRegisterStep(1);
        return;
      }
      if(['register','reset-password'].includes(mode) && passwordValue!==confirmValue) throw new Error('The passwords do not match.');
      const result=await request<{verificationSent?:boolean}>(mode,mode==='verify-email' && !token?{code:data.code}:{...registration,...data,token});
      if(mode==='register') window.location.assign(result.verificationSent?'/verify-email':'/profile?setup=1');
      else if(mode==='login') window.location.assign('/profile');
      else if(mode==='verify-email') window.location.assign('/profile?setup=1');
      else setMessage(mode==='forgot-password' ? 'If an account uses this address, a reset link is on its way.' : 'Password updated. Sign in with your new password.');
    } catch(error) {setError((error as Error).message);} finally {setBusy(false);}
  };
  return <div className="account-page auth-page">
    <header className="account-top container"><Brand/><Link href="/"><ArrowLeft size={16}/> Back to play</Link></header>
    <main className="auth-layout container"><section className="auth-intro"><span className="home-kicker">YOUR BRO PLAY ACCOUNT</span><h1>Good games.<br/>Better company.</h1><p>A familiar board and a few familiar faces. That’s all a game night needs.</p><div className="auth-board-mark" aria-hidden="true"><i/><i/><i/><i/></div><span className="auth-footnote"><ShieldCheck size={16}/> Secure account sign-in.</span></section>
      <section className="auth-card"><span className="account-kicker">{mode==='register' ? `JOIN THE TABLE / ${registerStep+1} OF 2` : 'WELCOME BACK'}</span><h2>{copy[mode][0]}</h2><p>{copy[mode][1]}</p>
        {configured===false && <p className="account-notice" role="status">Accounts are temporarily unavailable. You can still <Link href="/play/ludo?mode=computer">play as a guest</Link>.</p>}
        {configured && !emailEnabled && ['forgot-password','verify-email'].includes(mode) && !token && <p className="account-notice" role="status">Email delivery is being set up. Please try again soon.</p>}
        {message ? <div className="account-success" role="status"><Check size={22}/><p>{message}</p><Link className="ui-button ui-button--primary" href={mode==='verify-email'?'/profile':'/login'}>Continue <ArrowRight size={16}/></Link></div> : <form onSubmit={submit} className="account-form">
          {mode==='register' && registerStep===0 && <><label>Display name<input className="ui-input" name="name" autoComplete="name" maxLength={24} required placeholder="What should we call you?" defaultValue={registration.name}/></label><label>Username<input className="ui-input" name="username" aria-label="Username" autoComplete="username" pattern="[a-z0-9_]{3,24}" minLength={3} maxLength={24} required placeholder="your_name" defaultValue={registration.username}/><small>3–24 lowercase letters, numbers, or underscores.</small></label></>}
          {(['login','forgot-password'].includes(mode) || mode==='register' && registerStep===0) && <label>Email<input className="ui-input" type="email" name="email" autoComplete="email" maxLength={254} required placeholder="you@example.com" defaultValue={registration.email}/></label>}
          {mode==='register' && registerStep===1 && <div className="auth-step-note">Creating an account for <strong>{registration.email}</strong><button type="button" onClick={()=>setRegisterStep(0)}>Edit</button></div>}
          {(['login','reset-password'].includes(mode) || mode==='register' && registerStep===1) && <label>Password<input className="ui-input" type="password" name="password" aria-label="Password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?1:12} maxLength={128} required value={passwordValue} onChange={event=>setPasswordValue(event.target.value)}/>{mode!=='login' && <small>At least 12 characters. A memorable phrase works well.</small>}</label>}
          {(['reset-password'].includes(mode) || mode==='register' && registerStep===1) && <label>Confirm password<input className="ui-input" type="password" name="confirmation" autoComplete="new-password" minLength={12} maxLength={128} required value={confirmValue} onChange={event=>setConfirmValue(event.target.value)}/></label>}
          {mode==='verify-email' && !token && <label>Verification code<input className="ui-input auth-otp" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="000000" aria-label="Verification code"/></label>}
          {mode==='login' && <Link className="account-text-link" href="/forgot-password">Forgot password?</Link>}
          {notice && <p className="account-status" role="status">{notice}</p>}
          {error && <p className="ui-error" role="alert">{error}</p>}
          <button className="ui-button ui-button--primary" disabled={busy || configured===false || (mode==='reset-password' && !token) || (mode==='forgot-password' && !emailEnabled)}>{busy?'Please wait…':mode==='register' && registerStep===0?'Continue':copy[mode][2]} <ArrowRight size={16}/></button>
          {mode==='reset-password' && !token && <p className="account-notice">Open the link from your email to continue.</p>}
        </form>}
        {mode==='verify-email' && !token && !message && <button className="account-resend" type="button" disabled={busy || !emailEnabled} onClick={async()=>{setBusy(true);setError('');try{await request('verification',{});setNotice('A new code is on its way.');}catch(error){setError((error as Error).message);}finally{setBusy(false);}}}>Send a new code</button>}
        <div className="auth-switch">{mode==='login'?<>New around here? <Link href="/register">Create an account</Link></>:<Link href="/login">Back to sign in</Link>}</div>
      </section></main>
  </div>;
}
