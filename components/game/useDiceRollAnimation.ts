'use client';

import { useEffect, useRef, useState } from 'react';
import type { LudoState } from '@/lib/ludo';

export type DiceRollVisual = {
  key: number;
  result: number | null;
  stage: 'rolling' | 'landed';
};

export function useDiceRollAnimation(lastRoll: LudoState['lastRoll'], onRoll: () => void, error: string) {
  const [visual, setVisual] = useState<DiceRollVisual | null>(null);
  const seenRoll = useRef(lastRoll?.sequence ?? null);
  const sequence = useRef(0);
  const startedAt = useRef(0);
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
    startedAt.current = performance.now();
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
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setVisual({ key, result: value, stage: 'rolling' });
    const remaining = reducedMotion ? 0 : Math.max(0, 680 - (performance.now() - startedAt.current));
    settleTimer.current = window.setTimeout(() => {
      if (sequence.current !== key) return;
      setVisual({ key, result: value, stage: 'landed' });
      hideTimer.current = window.setTimeout(() => {
        if (sequence.current === key) setVisual(null);
      }, reducedMotion ? 200 : 420);
    }, remaining);
  };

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
    pending.current = true;
    start();
    onRoll();
  };

  return { visual, roll, busy: pending.current || visual !== null };
}
