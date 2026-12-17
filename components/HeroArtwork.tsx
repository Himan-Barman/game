import { ArrowUpRight, Dice6 } from 'lucide-react';
import { LudoBoard } from '@/components/LudoBoard';
import { Die3D } from '@/components/Die3D';
import { createGame } from '@/lib/ludo';

const base = createGame([
  { id: 'coral', name: 'Maya' },
  { id: 'blue', name: 'You' },
  { id: 'gold', name: 'Sam' },
  { id: 'mint', name: 'Ria' },
]);
const preview = {
  ...base,
  tokens: {
    coral: [-1, 0, 9, 54],
    blue: [-1, 16, 28, 53],
    gold: [-1, -1, 4, 25],
    mint: [-1, 8, 21, 55],
  },
};
const previewPalette = ['#d65f74', '#5f8ed0', '#e5b657', '#49b997'];

export function HeroArtwork() {
  return <div className="hero-artwork" aria-hidden="true">
    <div className="hero-artwork__texture" />
    <div className="hero-artwork__topline"><span>CLASSIC LUDO</span><span><i /><i /><i /><i /> FOUR AT THE TABLE <ArrowUpRight size={13} /></span></div>
    <div className="hero-artwork__table"><div className="hero-artwork__board-shell"><div className="hero-artwork__board"><LudoBoard state={preview} palette={previewPalette} /></div></div></div>
    <div className="hero-artwork__dice"><Die3D value={6} /></div>
    <div className="hero-artwork__callout"><span className="hero-artwork__callout-icon"><Dice6 size={18} /></span><div><small>YOUR TURN</small><strong>Six. Make it count.</strong></div></div>
    <div className="hero-artwork__bottomline"><span>GOOD GAMES. GREAT COMPANY.</span><span>BRO PLAY / 01</span></div>
  </div>;
}
