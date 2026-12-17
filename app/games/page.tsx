import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Brand, Eyebrow, GameCard } from '@/components/ui';

export default function Games() {
  return <div className="catalog-page">
    <header className="catalog-header container"><Brand /><Link href="/" className="catalog-header__back"><ArrowLeft size={17} /> Back to home</Link></header>
    <main className="container catalog-main">
      <Eyebrow>THE GAME SHELF</Eyebrow>
      <h1>Find your next<br /><span>favorite.</span></h1>
      <p>We’re starting with the one that brings everyone around the table.</p>
      <div className="game-grid">
        <GameCard game="ludo" title="Ludo" subtitle="2–6 players · local, computer, online" href="/play/ludo?mode=computer" />
        <GameCard game="chess" title="Chess" subtitle="Coming later" />
        <GameCard game="carrom" title="Carrom" subtitle="Coming later" />
      </div>
    </main>
  </div>;
}
