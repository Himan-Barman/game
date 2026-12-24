'use client';

import { ArrowRight, Bot, Globe2, LockKeyhole, Users } from 'lucide-react';
import { DiceFace } from '@/components/DiceFace';
import { Button, Field, PlayerAvatar, SelectInput, TextInput } from '@/components/ui';
import type { Difficulty } from '@/lib/ludo';
import type { Mode, PlayProfile } from '@/lib/game-types';

const modeDetails = {
  computer: { title: 'Vs computer', description: 'Set the difficulty and take on computer opponents.', Icon: Bot },
  local: { title: 'Pass & play', description: 'Take turns on the same device.', Icon: Users },
  online: { title: 'Play online', description: 'Choose a table size to find other players.', Icon: Globe2 },
  private: { title: 'Private room', description: 'Create a room for friends or join with their room ID.', Icon: LockKeyhole },
} satisfies Record<Mode, { title: string; description: string; Icon: typeof Bot }>;

export function GameSetup({ mode, profile, count, difficulty, name, roomCode, onlineReady, error, onCount, onDifficulty, onName, onRoomCode, onStartLocal, onOnlineAction, onJoin }: {
  mode: Mode;
  profile: PlayProfile | null;
  count: number;
  difficulty: Difficulty;
  name: string;
  roomCode: string;
  onlineReady: boolean;
  error: string;
  onCount: (count: number) => void;
  onDifficulty: (difficulty: Difficulty) => void;
  onName: (name: string) => void;
  onRoomCode: (code: string) => void;
  onStartLocal: () => void;
  onOnlineAction: () => void;
  onJoin: () => void;
}) {
  const { title, description, Icon } = modeDetails[mode];
  const isLocal = mode === 'local' || mode === 'computer';

  return <main className="setup-page container">
    <div className="setup-layout">
      <section className="setup-panel" aria-labelledby="setup-title">
        <header className="setup-panel__heading">
          <span className="setup-panel__icon"><Icon size={22} aria-hidden="true"/></span>
          <div><h1 id="setup-title">{title}</h1><p>{description}</p></div>
        </header>

        <div className="setup-fields">
          {profile
            ? <div className="setup-profile">
                <PlayerAvatar name={profile.name} photo={profile.avatar} color="var(--color-cream)"/>
                <div><strong>{profile.name}</strong><small>@{profile.username}</small></div>
              </div>
            : <Field label="Guest name" htmlFor="player-name">
                <TextInput id="player-name" value={name} onChange={event => onName(event.target.value)} maxLength={24}/>
              </Field>}

          <div className="setup-field">
            <span>{mode === 'private' ? 'Room size' : 'Players'}</span>
            <div className="count-picker" role="group" aria-label="Number of players">
              {[2, 3, 4, 5, 6].map(number => <button
                type="button"
                key={number}
                aria-pressed={count === number}
                className={count === number ? 'is-selected' : ''}
                onClick={() => onCount(number)}
              >{number}</button>)}
            </div>
          </div>

          {mode === 'computer' && <Field label="Computer level" htmlFor="difficulty">
            <SelectInput id="difficulty" value={difficulty} onChange={event => onDifficulty(event.target.value as Difficulty)}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </SelectInput>
          </Field>}
        </div>

        <div className="setup-actions">
          {isLocal
            ? <Button className="setup-panel__main-action" onClick={onStartLocal}>Start game <ArrowRight size={18}/></Button>
            : <Button className="setup-panel__main-action" disabled={!onlineReady} onClick={onOnlineAction}>
                {mode === 'online' ? 'Find players' : 'Create room'} <ArrowRight size={18}/>
              </Button>}
          {mode === 'private' && <form className="setup-join" onSubmit={event => { event.preventDefault(); if(onlineReady&&/^\d{6}$/.test(roomCode))onJoin(); }}>
            <TextInput aria-label="Six-digit room ID" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required
              value={roomCode} onChange={event => onRoomCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit room ID"/>
            <Button type="submit" variant="secondary" disabled={!onlineReady || !/^\d{6}$/.test(roomCode)}>Join</Button>
          </form>}
          {!isLocal&&!onlineReady&&!error&&<p className="lobby-status" role="status">Room controls are available once connected.</p>}
          {error && <p className="ui-error" role="alert">{error}</p>}
        </div>
      </section>

      <aside className="setup-note" aria-label="Board details">
        <div className="setup-note__top"><span>Classic Ludo</span><span>{count > 4 ? 'Six-seat board' : 'Four-seat board'}</span></div>
        <div className="setup-note__illustration" aria-hidden="true">
          <span className="setup-note__ring"/><DiceFace value={5} className="setup-note__die"/>
          <span className="setup-note__piece setup-note__piece--a"/><span className="setup-note__piece setup-note__piece--b"/><span className="setup-note__piece setup-note__piece--c"/>
        </div>
        <div className="setup-note__bottom"><strong>{count}</strong> {mode === 'private' ? 'seats' : 'players'}</div>
      </aside>
    </div>
  </main>;
}
