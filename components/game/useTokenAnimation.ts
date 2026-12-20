'use client';

import { useLayoutEffect, useState } from 'react';
import type { LudoState } from '@/lib/ludo';

type Positions = LudoState['tokens'];
const STEP_MS = 120;

export function useTokenAnimation(tokens: Positions) {
  // Room presence and chat updates can resend the same positions in a new object.
  const target = JSON.stringify(tokens);
  const [frame, setFrame] = useState<{ target: string | null; positions: Positions }>({ target, positions: tokens });

  useLayoutEffect(() => {
    if (frame.target === target) return;
    const destination: Positions = JSON.parse(target);
    const moves = Object.entries(destination).flatMap(([id, steps]) =>
      steps.flatMap((step, index) => {
        const from = frame.positions[id]?.[index];
        if (from === undefined || step <= from || step - from > 6) return [];
        return [{ id, index, from, step }];
      }),
    );
    if (!moves.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setFrame({ target, positions: destination });
      return;
    }

    const duration = Math.max(...moves.map(({ from, step }) => step - from));
    let beat = 0;
    const timer = window.setInterval(() => {
      beat++;
      if (beat > duration) {
        window.clearInterval(timer);
        setFrame({ target, positions: destination });
        return;
      }
      const positions = Object.fromEntries(Object.entries(frame.positions).map(([id, steps]) => [id, [...steps]]));
      for (const { id, index, from, step } of moves) positions[id][index] = Math.min(from + beat, step);
      setFrame({ target: null, positions });
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [target]);

  return { positions: frame.positions, moving: frame.target !== target };
}
