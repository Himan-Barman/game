import Link from 'next/link';
import { ArrowUpRight, Bot, Globe2, LockKeyhole, Users } from 'lucide-react';
import { Brand, ButtonLink } from '@/components/ui';
import { HeroArtwork } from '@/components/HeroArtwork';
import './home.css';
import { signedInUser } from '@/lib/server-session';
import { redirect } from 'next/navigation';

const modes = [
  { mode: 'online', icon: Globe2, title: 'Find a match', note: 'Play with people online' },
  { mode: 'private', icon: LockKeyhole, title: 'Invite your friends', note: 'Your room, your people' },
  { mode: 'computer', icon: Bot, title: 'Play the computer', note: 'Three difficulty levels' },
  { mode: 'local', icon: Users, title: 'Pass & play', note: 'Share a screen together' },
];

export default async function Home() {
  if (await signedInUser()) redirect('/home');
  return <div className="play-home">
    <header className="home-nav container"><Brand /><nav aria-label="Main navigation"><a href="#play">Play</a><Link href="/games">Games</Link><a href="#rules">Rules</a><Link href="/profile">Your profile</Link></nav><div className="home-nav__actions"><Link href="/login" className="home-signin">Sign in</Link><ButtonLink href="/register" variant="secondary">Create account</ButtonLink></div></header>
    <main className="container">
      <section className="home-feature">
        <div className="home-feature__copy"><span className="home-kicker">LUDO / 2–6 PLAYERS</span><h1>A little luck.<br />A better move.</h1><p>The familiar board. The friends you came with. A game that can turn on a single roll.</p><ButtonLink href="/play/ludo?mode=online" arrow>Play Ludo</ButtonLink><span className="home-feature__hint">Guest play available</span></div>
        <HeroArtwork />
      </section>
      <section id="play" className="home-modes" aria-labelledby="play-title"><div className="home-section-title"><h2 id="play-title">Choose your table</h2><span>One board. Four ways to play.</span></div><div className="home-mode-list">{modes.map(({mode,icon:Icon,title,note})=><Link key={mode} href={'/play/ludo?mode='+mode} className="home-mode"><Icon size={24}/><span><strong>{title}</strong><small>{note}</small></span><ArrowUpRight size={20}/></Link>)}</div></section>
      <section id="rules" className="home-rules"><div><span className="home-kicker">THE BASICS</span><h2>Four tokens.<br />One way home.</h2></div><ol><li><strong>Roll a six to enter</strong><p>Bring a token onto the track. A six gives you another roll.</p></li><li><strong>Choose your move</strong><p>Land on a rival to send them back. Marked safe squares protect everyone.</p></li><li><strong>Bring all four home</strong><p>You need an exact roll to finish. Three sixes in a row end your turn.</p></li></ol></section>
    </main><footer className="home-footer container"><Brand compact/><span>Hey bro, let’s play.</span><Link href="/games">Browse games <ArrowUpRight size={14}/></Link></footer>
  </div>;
}
