import Link from 'next/link';
import { games } from '@/games/catalog';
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
        {games.map(game=><GameCard key={game.id} game={game.artwork} title={game.name} subtitle={game.description} href={game.href}/>)}
      </div>
      <p><a href="/stickers/credits.txt">Sticker artwork credits</a></p>
    </main>
  </div>;
}
