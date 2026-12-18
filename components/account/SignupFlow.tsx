'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { request } from '@/lib/api-client';
import { AuthShell } from './AuthShell';

type Stage=0|1|2;
type Availability='idle'|'checking'|'available'|'taken';
const titles=['Choose your handle.','Check your inbox.','Make it yours.'] as const;
const descriptions=['Pick a username that’s yours, then add your email.','Enter the six-digit code we sent to your email.','Your email is verified. Add your name and a secure password.'] as const;

export function SignupFlow() {
  const [stage,setStage]=useState<Stage>(0);
  const [username,setUsername]=useState('');
  const [email,setEmail]=useState('');
  const [code,setCode]=useState('');
  const [name,setName]=useState('');
  const [password,setPassword]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [availability,setAvailability]=useState<Availability>('idle');
  const [emailEnabled,setEmailEnabled]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [resent,setResent]=useState(false);

  useEffect(()=>{
    Promise.all([request<{email:boolean}>('config'),request<{stage:Stage;username?:string;email?:string}>('signup/status')])
      .then(([config,status])=>{setEmailEnabled(config.email);setStage(status.stage);setUsername(status.username??'');setEmail(status.email??'');})
      .catch(()=>setError('Sign up is temporarily unavailable. Please try again.'))
      .finally(()=>setLoaded(true));
  },[]);
  useEffect(()=>{
    if(stage!==0 || !/^[a-z0-9_]{3,24}$/.test(username)) {setAvailability('idle');return;}
    let active=true;
    setAvailability('checking');
    const timer=setTimeout(()=>{
      request<{available:boolean}>(`signup/username?username=${encodeURIComponent(username)}`)
        .then(result=>{if(active)setAvailability(result.available?'available':'taken');})
        .catch(()=>{if(active)setAvailability('idle');});
    },350);
    return ()=>{active=false;clearTimeout(timer);};
  },[stage,username]);

  const submit=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setError('');setBusy(true);
    try {
      if(stage===0) {
        await request('signup/start',{username,email});
        setStage(1);setResent(false);
      } else if(stage===1) {
        await request('signup/verify',{code});
        setStage(2);
      } else {
        if(password!==confirmation) throw new Error('The passwords do not match.');
        await request('signup/complete',{name,password});
        window.location.assign('/profile?setup=1');
      }
    } catch(error) {setError((error as Error).message);} finally {setBusy(false);}
  };
  const edit=async()=>{
    setBusy(true);setError('');
    try {await request('signup/cancel',{});setStage(0);setCode('');}
    catch(error) {setError((error as Error).message);} finally {setBusy(false);}
  };
  const resend=async()=>{
    setBusy(true);setError('');
    try {await request('signup/resend',{});setResent(true);}
    catch(error) {setError((error as Error).message);} finally {setBusy(false);}
  };

  return <AuthShell eyebrow={`JOIN THE TABLE / 0${stage+1} OF 03`} title={titles[stage]} description={descriptions[stage]}>
    <div className="signup-progress" aria-label={`Sign up step ${stage+1} of 3`}>{[0,1,2].map(index=><span key={index} className={index<=stage?'is-active':''}/>)}</div>
    {!emailEnabled && loaded && <p className="account-notice" role="status">Email sign up is temporarily unavailable. Please try again soon.</p>}
    <form className="account-form" onSubmit={submit}>
      {stage===0 && <>
        <label>Username<input className="ui-input" name="username" aria-label="Username" autoComplete="username" pattern="[a-z0-9_]{3,24}" minLength={3} maxLength={24} required disabled={!loaded || busy} placeholder="your_name" value={username} onChange={event=>setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g,''))}/>
          <small className={availability==='taken'?'signup-unavailable':availability==='available'?'signup-available':''} role="status">{availability==='checking'?'Checking username…':availability==='available'?'This username is available.':availability==='taken'?'This username is already taken.':'3–24 lowercase letters, numbers, or underscores.'}</small></label>
        <label>Email<input className="ui-input" type="email" name="email" autoComplete="email" maxLength={254} required disabled={!loaded || busy} placeholder="you@example.com" value={email} onChange={event=>setEmail(event.target.value)}/></label>
      </>}
      {stage===1 && <>
        <div className="auth-step-note">{resent?'New code sent to':'Code sent to'} <strong>{email}</strong><button type="button" onClick={edit} disabled={busy}>Edit</button></div>
        <label>Verification code<input className="ui-input auth-otp" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus placeholder="000000" value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,'').slice(0,6))}/></label>
      </>}
      {stage===2 && <>
        <div className="signup-verified"><CheckCircle2 size={17}/> {email} verified</div>
        <label>Display name<input className="ui-input" name="name" autoComplete="name" maxLength={24} required placeholder="What should we call you?" value={name} onChange={event=>setName(event.target.value)}/></label>
        <label>Password<input className="ui-input" type="password" name="password" aria-label="Password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={event=>setPassword(event.target.value)}/><small>At least 12 characters. A memorable phrase works well.</small></label>
        <label>Confirm password<input className="ui-input" type="password" name="confirmation" autoComplete="new-password" minLength={12} maxLength={128} required value={confirmation} onChange={event=>setConfirmation(event.target.value)}/></label>
      </>}
      {error && <p className="ui-error" role="alert">{error}</p>}
      <button className="ui-button ui-button--primary" disabled={!loaded || !emailEnabled || busy || (stage===0 && availability==='taken')}>{busy?'Please wait…':stage===0?'Email me a code':stage===1?'Verify email':'Create account'} <ArrowRight size={16}/></button>
    </form>
    {stage===1 && <button className="account-resend" type="button" disabled={busy} onClick={resend}>Send a new code</button>}
    <div className="auth-switch">Already have an account? <Link href="/login">Sign in</Link></div>
  </AuthShell>;
}
