'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LudoState } from '@/lib/ludo';
import { diceImpact, diceRollSound, unlockGameAudio } from '@/lib/game-audio';
import { DICE_TUMBLE_MS, DICE_HOLD_MS } from '@/lib/ludo-presentation';

export type DiceRollVisual = {
  playerId: string;
  result: number | null;
  rolling: boolean;
};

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
      timer.current = window.setTimeout(() => setVisual(null), DICE_HOLD_MS);
    }, reduceMotion ? 0 : DICE_TUMBLE_MS);
  }, [lastRoll, currentId]);

  useEffect(() => {
    if (!visual?.rolling) return;
    return diceRollSound(DICE_TUMBLE_MS);
  }, [visual?.playerId, visual?.rolling, visual?.result]);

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
