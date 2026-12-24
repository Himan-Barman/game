import Link from 'next/link';
import { ArrowUpRight, Bot, Globe2, Headphones, LockKeyhole, ShieldCheck, UserRound, Users } from 'lucide-react';
import { Brand, ButtonLink } from '@/components/ui';
import { HeroArtwork } from '@/components/HeroArtwork';
import './home.css';
import { signedInUser } from '@/lib/server-session';
import { redirect } from 'next/navigation';

const modes = [
  { mode: 'private', icon: LockKeyhole, title: 'Play with friends', note: 'Open a private room and share the link.' },
  { mode: 'online', icon: Globe2, title: 'Play online', note: 'Find a table with other players.' },
  { mode: 'computer', icon: Bot, title: 'Vs computer', note: 'Practice at one of three difficulty levels.' },
  { mode: 'local', icon: Users, title: 'Pass & play', note: 'Take turns together on the same device.' },
];

const features = [[Users,'2–6 players'],[Headphones,'Voice chat in online rooms'],[UserRound,'Free guest play'],[ShieldCheck,'Ad-free']] as const;

export default async function Home() {
  if (await signedInUser()) redirect('/home');
  return <div className="play-home">
    <header className="home-nav container"><Brand /><nav aria-label="Main navigation"><a href="#play">Play</a><Link href="/games">Games</Link><a href="#rules">Rules</a><Link href="/profile">Your profile</Link></nav><div className="home-nav__actions"><Link href="/login" className="home-signin">Sign in</Link><ButtonLink href="/register" variant="secondary">Create account</ButtonLink></div></header>
    <main className="container">
      <section className="home-feature">
        <div className="home-feature__copy">
          <span className="home-kicker">CLASSIC LUDO</span>
          <h1>Game night,<br/><em>any night.</em></h1>
          <p>Pull up a seat for a round of Ludo. Invite your friends to a private table or find a match online.</p>
          <div className="home-feature__actions"><ButtonLink href="/play/ludo?mode=private" arrow>Play with friends</ButtonLink><ButtonLink href="/play/ludo?mode=online" variant="secondary">Play online</ButtonLink></div>
          <ul className="home-feature__facts">{features.map(([Icon,label])=><li key={label}><Icon size={16} aria-hidden="true"/>{label}</li>)}</ul>
        </div>
        <HeroArtwork />
      </section>
      <section id="play" className="home-modes" aria-labelledby="play-title"><div className="home-section-title"><h2 id="play-title">Choose your table</h2><Link href="/games">Game library <ArrowUpRight size={15}/></Link></div><div className="home-mode-list">{modes.map(({mode,icon:Icon,title,note})=><Link key={mode} href={'/play/ludo?mode='+mode} className="home-mode" data-mode={mode}><span className="home-mode__icon"><Icon size={24} aria-hidden="true"/></span><span><strong>{title}</strong><small>{note}</small></span><ArrowUpRight className="home-mode__arrow" size={18} aria-hidden="true"/></Link>)}</div></section>
      <section id="rules" className="home-rules"><div><span className="home-kicker">THE BASICS</span><h2>Four tokens.<br />{' '}One way home.</h2></div><ol><li><strong>Roll a six to enter</strong><p>Bring a token onto the track. A six gives you another roll.</p></li><li><strong>Choose your move</strong><p>Land on a rival to send them back. Marked safe squares protect everyone.</p></li><li><strong>Bring all four home</strong><p>You need an exact roll to finish. Three sixes in a row end your turn.</p></li></ol></section>
    </main><footer className="home-footer container"><Brand compact/><span>Hey bro, let’s play.</span><Link href="/games">Browse games <ArrowUpRight size={14}/></Link></footer>
  </div>;
}
