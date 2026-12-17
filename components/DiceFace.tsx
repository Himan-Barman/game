const pips: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function DiceFace({ value = 5, className = '', ariaHidden = false }: { value?: number | null; className?: string; ariaHidden?: boolean }) {
  const shown = value ?? 5;
  return <span className={`ui-dice ${className}`.trim()} role="img" aria-label={value ? `Dice shows ${value}` : 'Dice'} aria-hidden={ariaHidden || undefined}>
    {Array.from({ length: 9 }, (_, index) => <i key={index} className={pips[shown]?.includes(index) ? 'is-visible' : ''} />)}
  </span>;
}
