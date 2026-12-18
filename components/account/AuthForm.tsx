'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { request } from '@/lib/api-client';
import { SignupFlow } from './SignupFlow';
import { AuthShell } from './AuthShell';

export type AuthMode='login'|'register'|'forgot-password'|'reset-password'|'verify-email';
type ExistingMode=Exclude<AuthMode,'register'>;
const copy: Record<ExistingMode,[string,string,string]>={
  login:['Your seat is waiting.','Sign in to keep your matches and your people together.','Sign in'],
  'forgot-password':['Let’s get you back in.','Enter your email and we’ll send a secure reset link.','Send reset link'],
  'reset-password':['A fresh start.','Choose a new password with at least 12 characters.','Save new password'],
  'verify-email':['Check your inbox.','Enter the six-digit code we sent to your email.','Verify email'],
};

export default function AuthForm({mode}:{mode:AuthMode}) {
  return mode==='register'?<SignupFlow/>:<ExistingAuthForm mode={mode}/>;
}

function ExistingAuthForm({mode}:{mode:ExistingMode}) {
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [token,setToken]=useState('');
  const [configured,setConfigured]=useState<boolean|null>(null);
  const [emailEnabled,setEmailEnabled]=useState(false);
  const [passwordValue,setPasswordValue]=useState('');
  const [confirmValue,setConfirmValue]=useState('');
  useEffect(()=>{
    const value=new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    setToken(value);
    if(value) window.history.replaceState(null,'',window.location.pathname);
    request<{email:boolean}>('config').then(config=>{setConfigured(true);setEmailEnabled(config.email);}).catch(()=>setConfigured(false));
  },[]);
  const submit=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setError('');setBusy(true);
    const data=Object.fromEntries(new FormData(event.currentTarget));
    try {
      if(mode==='reset-password' && passwordValue!==confirmValue) throw new Error('The passwords do not match.');
      await request(mode,mode==='verify-email' && !token?{code:data.code}:{...data,token});
      if(mode==='login') window.location.assign('/profile');
      else if(mode==='verify-email') window.location.assign('/profile?setup=1');
      else setMessage(mode==='forgot-password' ? 'If an account uses this address, a reset link is on its way.' : 'Password updated. Sign in with your new password.');
    } catch(error) {setError((error as Error).message);} finally {setBusy(false);}
  };
  return <AuthShell eyebrow="WELCOME BACK" title={copy[mode][0]} description={copy[mode][1]}>
        {configured===false && <p className="account-notice" role="status">Accounts are temporarily unavailable. You can still <Link href="/play/ludo?mode=computer">play as a guest</Link>.</p>}
        {configured && !emailEnabled && ['forgot-password','verify-email'].includes(mode) && !token && <p className="account-notice" role="status">Email delivery is being set up. Please try again soon.</p>}
        {message ? <div className="account-success" role="status"><Check size={22}/><p>{message}</p><Link className="ui-button ui-button--primary" href={mode==='verify-email'?'/profile':'/login'}>Continue <ArrowRight size={16}/></Link></div> : <form onSubmit={submit} className="account-form">
          {(['login','forgot-password'].includes(mode)) && <label>Email<input className="ui-input" type="email" name="email" autoComplete="email" maxLength={254} required placeholder="you@example.com"/></label>}
          {(['login','reset-password'].includes(mode)) && <label>Password<input className="ui-input" type="password" name="password" aria-label="Password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?1:12} maxLength={128} required value={passwordValue} onChange={event=>setPasswordValue(event.target.value)}/>{mode!=='login' && <small>At least 12 characters. A memorable phrase works well.</small>}</label>}
          {mode==='reset-password' && <label>Confirm password<input className="ui-input" type="password" name="confirmation" autoComplete="new-password" minLength={12} maxLength={128} required value={confirmValue} onChange={event=>setConfirmValue(event.target.value)}/></label>}
          {mode==='verify-email' && !token && <label>Verification code<input className="ui-input auth-otp" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="000000" aria-label="Verification code"/></label>}
          {mode==='login' && <Link className="account-text-link" href="/forgot-password">Forgot password?</Link>}
          {notice && <p className="account-status" role="status">{notice}</p>}
          {error && <p className="ui-error" role="alert">{error}</p>}
          <button className="ui-button ui-button--primary" disabled={busy || configured===false || (mode==='reset-password' && !token) || (mode==='forgot-password' && !emailEnabled)}>{busy?'Please wait…':copy[mode][2]} <ArrowRight size={16}/></button>
          {mode==='reset-password' && !token && <p className="account-notice">Open the link from your email to continue.</p>}
        </form>}
        {mode==='verify-email' && !token && !message && <button className="account-resend" type="button" disabled={busy || !emailEnabled} onClick={async()=>{setBusy(true);setError('');try{await request('verification',{});setNotice('A new code is on its way.');}catch(error){setError((error as Error).message);}finally{setBusy(false);}}}>Send a new code</button>}
        <div className="auth-switch">{mode==='login'?<>New around here? <Link href="/register">Create an account</Link></>:<Link href="/login">Back to sign in</Link>}</div>
  </AuthShell>;
}
