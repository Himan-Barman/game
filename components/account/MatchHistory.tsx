'use client';

import { useState } from 'react';
import { ChevronRight, Clock3, Gamepad2, Trophy, Users, X } from 'lucide-react';
import { DismissibleDialog } from '@/components/DismissibleDialog';
import { PlayerAvatar } from '@/components/ui';

type Standing = { name:string; bot:boolean; place:number|null; you:boolean };
type Match = {
  id:string;
  game:string;
  started_at:string;
  finished_at:string|null;
  cancelled:boolean;
  players:number;
  place:number|null;
  winner:string|null;
  standings:Standing[];
};

function matchDate(value:string) {
  return new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
}

function matchDuration(match: Match) {
  if (!match.finished_at) return null;
  const minutes=Math.floor((Date.parse(match.finished_at)-Date.parse(match.started_at))/60_000);
  if (minutes<1) return 'Under 1 min';
  if (minutes<60) return `${minutes} min`;
  const hours=Math.floor(minutes/60);
  return minutes%60 ? `${hours} hr ${minutes%60} min` : `${hours} hr`;
}

function status(match: Match) {
  if (match.cancelled) return 'Cancelled';
  if (!match.finished_at) return 'In progress';
  return 'No winner recorded';
}

export function MatchHistory({matches}: {matches: Match[]}) {
  const [selected,setSelected]=useState<Match|null>(null);
  const duration=selected ? matchDuration(selected) : null;

  return <>
    <section className="match-history" aria-labelledby="recent-matches-title">
      <h2 id="recent-matches-title">Recent matches</h2>
      {!matches.length ? <p className="account-empty">Your online matches will appear here.</p> : <ul className="match-history__list">
        {matches.map(match=><li key={match.id}>
          <button type="button" className="match-history__row" onClick={()=>setSelected(match)} aria-haspopup="dialog">
            <span className="match-history__mark"><Gamepad2 size={20} aria-hidden="true"/></span>
            <span className="match-history__main"><strong>{match.game}</strong><small>{matchDate(match.started_at)} · {match.players} players</small></span>
            <span className="match-history__winner" data-winner={Boolean(match.winner)}>
              {match.winner ? <><Trophy size={15} aria-hidden="true"/><span>{match.winner} won</span></> : status(match)}
            </span>
            {match.place!==null&&<span className="match-history__place">{match.place===1?'You won':`You #${match.place}`}</span>}
            <ChevronRight className="match-history__chevron" size={17} aria-hidden="true"/>
          </button>
        </li>)}
      </ul>}
    </section>

    <DismissibleDialog open={selected!==null} onClose={()=>setSelected(null)} className="history-result" aria-labelledby="history-result-title">
      {selected&&<>
        <header className="history-result__header">
          <div><h2 id="history-result-title">Match result</h2><p>{selected.game} · {matchDate(selected.started_at)}</p></div>
          <form method="dialog"><button type="submit" className="history-result__close" aria-label="Close match result" autoFocus><X size={21}/></button></form>
        </header>
        <div className={selected.winner?'history-result__hero is-winner':'history-result__hero'}>
          {selected.winner ? <Trophy size={26} aria-hidden="true"/> : <Gamepad2 size={26} aria-hidden="true"/>}
          <div><small>{selected.winner?'Winner':'Match status'}</small><strong>{selected.winner??status(selected)}</strong></div>
        </div>
        <div className="history-result__meta">
          <span><Users size={15} aria-hidden="true"/>{selected.players} players</span>
          {duration&&<span><Clock3 size={15} aria-hidden="true"/>{duration}</span>}
        </div>
        <h3>{selected.winner?'Final standings':'Players'}</h3>
        <ol className="history-result__standings">
          {selected.standings.map((player,index)=><li key={index} data-winner={player.place===1}>
            <span className="history-result__rank" aria-label={player.place===null?'Unranked':`Place ${player.place}`}>{player.place??'—'}</span>
            <PlayerAvatar name={player.name} color="var(--color-surface-hover)" size="sm"/>
            <span className="history-result__player">{player.name}</span>
            {player.you&&<span className="history-result__tag">You</span>}
            {player.bot&&<span className="history-result__tag">Computer</span>}
          </li>)}
        </ol>
      </>}
    </DismissibleDialog>
  </>;
}
