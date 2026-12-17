import type { CSSProperties } from 'react';
import { DiceFace } from './DiceFace';

// Each pair of opposite faces sums to seven.
const sides = ['rotateY(0deg)', 'rotateY(90deg)', 'rotateX(90deg)', 'rotateX(-90deg)', 'rotateY(-90deg)', 'rotateY(180deg)'];
const poses = ['rotateY(0deg)', 'rotateY(-90deg)', 'rotateX(-90deg)', 'rotateX(90deg)', 'rotateY(90deg)', 'rotateY(180deg)'];

export function Die3D({ value, rolling = false }: { value: number; rolling?: boolean }) {
  return <span className="die-stage" data-rolling={rolling} aria-hidden="true">
    <span className="die-flight"><span className="die-orientation" style={{ '--pose': poses[value - 1] } as CSSProperties}>
      {sides.map((side, index) => <span className="die-side" key={side} style={{ transform: side + ' translateZ(calc(var(--edge) / 2))' }}>
        <DiceFace value={index + 1} ariaHidden />
      </span>)}
    </span></span>
  </span>;
}
