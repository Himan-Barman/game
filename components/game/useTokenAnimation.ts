'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { LudoState } from '@/lib/ludo';
import { tokenFrames, TOKEN_STEP_MS, type TokenFrame } from '@/lib/ludo-presentation';
import { tokenStepSound } from '@/lib/game-audio';

type Positions = LudoState['tokens'];
export function useTokenAnimation(tokens: Positions, paused = false) {
  // Presence/chat broadcasts must not restart an in-flight animation.
  const target = JSON.stringify(tokens);
  const received = useRef(target);
  const displayed = useRef(tokens);
  const queue = useRef<Positions[]>([]);
  const frames = useRef<TokenFrame[]>([]);
  const readyAt = useRef(0);
  const [frame, setFrame] = useState({ positions: tokens, moving: false, returning: [] as string[], duration: TOKEN_STEP_MS });

  useLayoutEffect(() => {
    if (received.current !== target) {
      received.current = target;
      queue.current.push(JSON.parse(target));
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      displayed.current = JSON.parse(target);
      queue.current = [];
      frames.current = [];
      setFrame({ positions: displayed.current, moving: false, returning: [], duration: 0 });
      return;
    }
    if (paused) {
      if (queue.current.length || frames.current.length) setFrame(previous => ({ ...previous, moving: true }));
      return;
    }
    let timer: number;
    const advance = () => {
      while (!frames.current.length && queue.current.length) {
        const destination = queue.current.shift()!;
        frames.current = tokenFrames(displayed.current, destination);
        if (!frames.current.length) displayed.current = destination;
      }
      const next = frames.current.shift();
      if (!next) {
        setFrame({ positions: displayed.current, moving: false, returning: [], duration: TOKEN_STEP_MS });
        return;
      }
      displayed.current = next.positions;
      setFrame({ ...next, moving: true });
      if (!next.returning.length) tokenStepSound();
      readyAt.current = performance.now() + next.duration;
      timer = window.setTimeout(advance, next.duration);
    };
    timer = window.setTimeout(advance, Math.max(0, readyAt.current - performance.now()));
    return () => window.clearTimeout(timer);
  }, [target, paused]);

  return { ...frame, moving: frame.moving || received.current !== target };
}
