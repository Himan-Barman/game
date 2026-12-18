'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Bot, Globe2, LockKeyhole, Users } from 'lucide-react';
import { DiceFace } from '@/components/DiceFace';
import { Button, Eyebrow, Field, SelectInput, TextInput } from '@/components/ui';
import type { Difficulty } from '@/lib/ludo';
import type { Mode } from '@/lib/game-types';

const choices = [
  { id: 'computer' as const, icon: Bot, label: 'Vs computer', note: 'A game on your schedule' },
  { id: 'local' as const, icon: Users, label: 'Pass & play', note: 'One device, your people' },
  { id: 'online' as const, icon: Globe2, label: 'Play online', note: 'Find real players' },
  { id: 'private' as const, icon: LockKeyhole, label: 'Private room', note: 'Play by invitation' },
];

export function GameSetup({ mode, count, difficulty, name, roomCode, connected, guestReady, error, onMode, onCount, onDifficulty, onName, onRoomCode, onStartLocal, onOnlineAction, onJoin }: {
  mode: Mode;
  count: number;
  difficulty: Difficulty;
  name: string;
  roomCode: string;
  connected: boolean;
  guestReady: boolean;
  error: string;
  onMode: (mode: Mode) => void;
  onCount: (count: number) => void;
  onDifficulty: (difficulty: Difficulty) => void;
  onName: (name: string) => void;
  onRoomCode: (code: string) => void;
  onStartLocal: () => void;
  onOnlineAction: () => void;
  onJoin: () => void;
}) {
  const [step, setStep] = useState<0 | 1>(0);
  const isLocal = mode === 'local' || mode === 'computer';
  return <main className="setup-page container">
    <div className="setup-page__heading"><Eyebrow dot>NEW GAME</Eyebrow><h1>Set up your table.</h1><p>Set the table, pick your people, and let the dice decide the rest.</p></div>
    <div className="setup-layout">
      <section className="setup-panel" data-step={step} aria-labelledby="setup-title">
        <div className="setup-panel__heading"><span>{step === 0 ? '01 / GAME SETUP' : '02 / FINAL DETAILS'}</span><h2 id="setup-title">{step === 0 ? 'How are we playing?' : 'Player details'}</h2></div>

        <div className="setup-step setup-step--mode">
          <div className="setup-modes" role="group" aria-label="Game mode">
            {choices.map(({ id, icon: Icon, label, note }) => <button key={id} type="button" className={`setup-mode ${mode === id ? 'is-selected' : ''}`} aria-pressed={mode === id} onClick={() => { onMode(id); setStep(0); }}><Icon size={21} strokeWidth={1.8} /><span><strong>{label}</strong><small>{note}</small></span><span className="setup-mode__check" aria-hidden="true" /></button>)}
          </div>
          <Field label="PLAYERS" hint={count > 4 ? 'Five and six players use the six-seat board.' : undefined}>
            <div className="count-picker" role="group" aria-label="Number of players">{[2, 3, 4, 5, 6].map(number => <button type="button" key={number} aria-pressed={count === number} className={count === number ? 'is-selected' : ''} onClick={() => onCount(number)}>{number}</button>)}</div>
          </Field>
        </div>

        <div className="setup-step setup-step--details">
          <Field label="YOUR NAME" htmlFor="player-name"><TextInput id="player-name" value={name} onChange={event => onName(event.target.value)} maxLength={24} placeholder="What should we call you?" /></Field>
          {mode === 'computer' && <Field label="COMPUTER LEVEL" htmlFor="difficulty"><SelectInput id="difficulty" value={difficulty} onChange={event => onDifficulty(event.target.value as Difficulty)}><option value="easy">Easy — a relaxed game</option><option value="medium">Medium — a worthy rival</option><option value="hard">Hard — think ahead</option></SelectInput></Field>}
          {isLocal ? <Button className="setup-panel__main-action" onClick={onStartLocal}>Start game <ArrowRight size={18} /></Button> : <div className="setup-online-actions"><Button disabled={!connected || !guestReady} onClick={onOnlineAction}>{mode === 'online' ? 'Find players' : 'Create room'} <ArrowRight size={18} /></Button><div className="setup-online-actions__join"><TextInput aria-label="Six-digit room ID" inputMode="numeric" pattern="[0-9]{6}" value={roomCode} onChange={event => onRoomCode(event.target.value.replace(/\D/g,'').slice(0, 6))} maxLength={6} placeholder="SIX-DIGIT ROOM ID" /><Button variant="secondary" disabled={!connected || !/^\d{6}$/.test(roomCode)} onClick={onJoin}>Join</Button></div><p>Online play needs a live connection.</p></div>}
          {error && <p className="ui-error" role="alert">{error}</p>}
        </div>

        <div className="setup-step-nav"><Button variant="quiet" className="setup-step-nav__back" onClick={() => setStep(0)}><ArrowLeft size={17} /> Back</Button><Button className="setup-step-nav__next" onClick={() => setStep(1)}>Continue <ArrowRight size={17} /></Button></div>
      </section>
      <aside className="setup-note" aria-label="About this game"><div className="setup-note__top"><span>CLASSIC LUDO</span><span>2—6 PLAYERS</span></div><div className="setup-note__illustration"><div className="setup-note__ring" /><DiceFace value={5} className="setup-note__die" /><i className="setup-note__piece setup-note__piece--a" /><i className="setup-note__piece setup-note__piece--b" /><i className="setup-note__piece setup-note__piece--c" /></div><div className="setup-note__bottom"><h3>The table is yours.</h3><p>Four tokens each. One very satisfying trip home.</p><span>NO ACCOUNT NEEDED <b>✳</b> PLAY YOUR WAY</span></div></aside>
    </div>
  </main>;
}
