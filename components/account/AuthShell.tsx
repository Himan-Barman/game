'use client';

import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Brand } from '@/components/ui';
import '@/app/account.css';

export function AuthShell({eyebrow,title,description,children}:{eyebrow:string;title:string;description:string;children:React.ReactNode}) {
  return <div className="account-page auth-page">
    <header className="account-top container"><Brand/><Link href="/"><ArrowLeft size={16}/> Back to play</Link></header>
    <main className="auth-layout container"><section className="auth-intro"><span className="home-kicker">YOUR BRO PLAY ACCOUNT</span><h1>Good games.<br/>Better company.</h1><p>A familiar board and a few familiar faces. That’s all a game night needs.</p><div className="auth-board-mark" aria-hidden="true"><i/><i/><i/><i/></div><span className="auth-footnote"><ShieldCheck size={16}/> Secure account sign-in.</span></section>
      <section className="auth-card"><span className="account-kicker">{eyebrow}</span><h2>{title}</h2><p>{description}</p>{children}</section>
    </main>
  </div>;
}
