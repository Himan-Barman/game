import Link from 'next/link';
import { ArrowRight, Bot, Globe2, LockKeyhole, Menu, Users } from 'lucide-react';
import { HeroArtwork } from '@/components/HeroArtwork';
import { Brand, ButtonLink, Eyebrow, GameCard, ModeCard, SectionHeading } from '@/components/ui';

const modes = [
  { icon: Globe2, title: 'Play online', description: 'Find real players for a proper match.', href: '/play/ludo?mode=online', tone: 'violet' as const },
  { icon: LockKeyhole, title: 'Private room', description: 'Bring your people. Share one code.', href: '/play/ludo?mode=private', tone: 'blue' as const },
  { icon: Bot, title: 'Vs computer', description: 'A quick game on your own time.', href: '/play/ludo?mode=computer', tone: 'amber' as const },
  { icon: Users, title: 'Pass & play', description: 'One screen, everyone around it.', href: '/play/ludo?mode=local', tone: 'mint' as const },
];

export default function Home() {
  return <div className="site-shell">
    <header className="site-header">
      <div className="container site-header__inner">
        <Brand />
        <nav className="site-header__nav" aria-label="Main navigation">
          <a href="#modes">Ways to play</a>
          <Link href="/games">Games</Link>
          <a href="#how">The rules</a>
        </nav>
        <ButtonLink href="/play/ludo?mode=computer" variant="secondary" className="site-header__action" arrow>Play now</ButtonLink>
        <a className="site-header__menu" href="#modes" aria-label="Jump to ways to play"><Menu size={22} /></a>
      </div>
    </header>

    <main>
      <section className="hero container">
        <div className="hero__content">
          <Eyebrow dot>CLASSIC LUDO</Eyebrow>
          <h1>Ludo.<br /><span>Take a seat.</span></h1>
          <p>Open a private table for friends, find an online opponent, or play a quick round against the computer.</p>
          <div className="hero__actions">
            <ButtonLink href="/play/ludo?mode=computer" arrow>Play the computer</ButtonLink>
            <ButtonLink href="#modes" variant="quiet">Choose a table <ArrowRight size={17} /></ButtonLink>
          </div>
          <div className="hero__meta"><span>2–6 PLAYERS</span><span aria-hidden="true">·</span><span>GUEST PLAY</span><span aria-hidden="true">·</span><span>FREE TO PLAY</span></div>
        </div>
        <HeroArtwork />
      </section>


      <section id="modes" className="section modes-section container">
        <SectionHeading eyebrow="PICK YOUR TABLE" title="Choose your table." />
        <div className="mode-grid">{modes.map((mode, index) => <ModeCard key={mode.title} {...mode} number={`0${index + 1}`} />)}</div>
      </section>

      <section className="story-section container">
        <div className="story-section__lead">
          <Eyebrow>THE CLASSIC NEVER LEFT</Eyebrow>
          <h2>The last token.<br />One square to go.<br /><em>Everyone watching.</em></h2>
        </div>
        <div className="story-section__aside">
          <span className="story-section__ornament" aria-hidden="true">✳</span>
          <p>We kept the little moments that make Ludo worth playing, then gave them a board that feels great on your phone and at your desk.</p>
          <div className="story-section__facts"><span>04 <small>TOKENS EACH</small></span><span>02—06 <small>PLAYERS</small></span><span>01 <small>WINNER</small></span></div>
        </div>
      </section>

      <section id="how" className="section how-section container">
        <SectionHeading eyebrow="YOUR FIRST ROUND" title="How to play" />
        <div className="step-grid">
          <div className="step-card"><span>01 /</span><h3>Choose your people</h3><p>Join a match, invite friends with a room code, or pass one device around.</p></div>
          <div className="step-card"><span>02 /</span><h3>Roll a six</h3><p>Bring a token onto the board, then find your way through the crowd.</p></div>
          <div className="step-card"><span>03 /</span><h3>Bring them home</h3><p>Get all four tokens to the center. It’s rarely as easy as it sounds.</p></div>
        </div>
      </section>

      <section className="section games-section container">
        <SectionHeading eyebrow="ON THE SHELF" title="The game library" />
        <div className="game-grid">
          <GameCard game="ludo" title="Ludo" subtitle="The classic game night rivalry" href="/play/ludo?mode=computer" />
          <GameCard game="chess" title="Chess" subtitle="A battle of minds" />
          <GameCard game="carrom" title="Carrom" subtitle="Line it up, make it count" />
        </div>
      </section>

      <section className="faq-section container">
        <div><Eyebrow>GOOD TO KNOW</Eyebrow><h2>Before you roll.</h2></div>
        <div className="faq-list">
          <details><summary>Do I need an account?</summary><p>No. You can play local, computer, and guest online games without signing up.</p></details>
          <details><summary>Can I play with five or six people?</summary><p>Yes. Larger matches use a dedicated six-seat board with a separate route and base for each player.</p></details>
          <details><summary>Can I play without internet?</summary><p>Local and computer games work offline after the game page has been loaded and cached. Online rooms need a connection.</p></details>
        </div>
      </section>

      <section className="closing-section container">
        <div><Eyebrow>ONE MORE ROUND?</Eyebrow><h2>The board’s ready<br />when you are.</h2></div>
        <ButtonLink href="/play/ludo?mode=computer" arrow>Let’s play</ButtonLink>
      </section>
    </main>

    <footer className="site-footer container">
      <div><Brand compact /><p>Good games. Great company.</p></div>
      <nav aria-label="Footer navigation"><Link href="/games">Games</Link><a href="#modes">Ways to play</a><a href="#how">How it works</a></nav>
      <small>© 2026 Bro Play</small>
    </footer>
  </div>;
}
