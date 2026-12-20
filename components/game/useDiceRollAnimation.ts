'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LudoState } from '@/lib/ludo';
import { diceImpact, unlockGameAudio } from '@/lib/game-audio';

export type DiceRollVisual = {
  playerId: string;
  result: number | null;
  rolling: boolean;
};

const TUMBLE_MS = 650;
const RESULT_HOLD_MS = 420;

export function useDiceRollAnimation(lastRoll: LudoState['lastRoll'], currentId: string, onRoll: () => void, error: string) {
  const [visual, setVisual] = useState<DiceRollVisual | null>(null);
  const seenRoll = useRef(lastRoll?.sequence);
  const previousTurn = useRef(currentId);
  const pendingPlayer = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const previousId = previousTurn.current;
    previousTurn.current = currentId;
    if (!lastRoll || lastRoll.sequence === seenRoll.current) return;
    seenRoll.current = lastRoll.sequence;
    window.clearTimeout(timer.current);
    const playerId = lastRoll.playerId ?? pendingPlayer.current ?? previousId;
    pendingPlayer.current = null;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setVisual({ playerId, result: lastRoll.value, rolling: !reduceMotion });
    timer.current = window.setTimeout(() => {
      diceImpact(.65);
      setVisual({ playerId, result: lastRoll.value, rolling: false });
      timer.current = window.setTimeout(() => setVisual(null), RESULT_HOLD_MS);
    }, reduceMotion ? 0 : TUMBLE_MS);
  }, [lastRoll, currentId]);

  useEffect(() => {
    if (!error || pendingPlayer.current === null) return;
    pendingPlayer.current = null;
    window.clearTimeout(timer.current);
    setVisual(null);
  }, [error]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const roll = () => {
    if (pendingPlayer.current !== null || visual) return;
    unlockGameAudio();
    pendingPlayer.current = currentId;
    setVisual({ playerId: currentId, result: null, rolling: true });
    timer.current = window.setTimeout(() => {
      pendingPlayer.current = null;
      setVisual(null);
    }, 7000);
    onRoll();
  };

  return { visual, roll, busy: visual !== null };
}
