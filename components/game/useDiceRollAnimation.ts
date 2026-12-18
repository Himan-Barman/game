'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LudoState } from '@/lib/ludo';
import { unlockGameAudio } from '@/lib/game-audio';

export type DiceRollVisual = {
  key: number;
  result: number | null;
  stage: 'rolling' | 'landed';
};

export function useDiceRollAnimation(lastRoll: LudoState['lastRoll'], onRoll: () => void, error: string) {
  const [visual, setVisual] = useState<DiceRollVisual | null>(null);
  const seenRoll = useRef(lastRoll?.sequence ?? null);
  const sequence = useRef(0);
  const pending = useRef(false);
  const settleTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);
  const fallbackTimer = useRef<number | null>(null);

  const clearTimers = () => {
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    if (fallbackTimer.current !== null) window.clearTimeout(fallbackTimer.current);
    settleTimer.current = hideTimer.current = fallbackTimer.current = null;
  };

  const start = () => {
    clearTimers();
    const key = ++sequence.current;
    setVisual({ key, result: null, stage: 'rolling' });
    fallbackTimer.current = window.setTimeout(() => {
      if (sequence.current !== key) return;
      pending.current = false;
      clearTimers();
      setVisual(null);
    }, 7000);
  };

  const settle = (value: number) => {
    const key = sequence.current;
    if (fallbackTimer.current !== null) window.clearTimeout(fallbackTimer.current);
    fallbackTimer.current = null;
    setVisual({ key, result: value, stage: 'rolling' });
    // Fail open if the dynamic renderer cannot load. Normal completion comes
    // from the animation itself, so slow downloads never unlock tokens early.
    settleTimer.current = window.setTimeout(() => {
      if (sequence.current !== key) return;
      setVisual(null);
    }, 10000);
  };

  const complete = useCallback((key: number) => {
    if(sequence.current !== key) return;
    if(settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    setVisual(previous=>previous?.key===key?{...previous,stage:'landed'}:previous);
    hideTimer.current=window.setTimeout(()=>{if(sequence.current===key)setVisual(null);},300);
  },[]);

  useEffect(() => {
    if (!lastRoll || lastRoll.sequence === seenRoll.current) return;
    seenRoll.current = lastRoll.sequence;
    if (!pending.current) start();
    pending.current = false;
    settle(lastRoll.value);
  }, [lastRoll?.sequence, lastRoll?.value]);

  useEffect(() => {
    if (!error || !pending.current) return;
    pending.current = false;
    clearTimers();
    setVisual(null);
  }, [error]);

  useEffect(() => () => clearTimers(), []);

  const roll = () => {
    if (pending.current || visual) return;
    unlockGameAudio();
    pending.current = true;
    start();
    onRoll();
  };

  return { visual, roll, complete, busy: pending.current || visual !== null };
}
