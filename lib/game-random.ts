/** Uniform Web Crypto sampling for local dice and random bot choices. */
export function randomIndex(size: number, draw: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0]): number {
  if (!Number.isSafeInteger(size) || size < 1 || size > 0x1_0000_0000) throw new Error('Invalid random range');
  const limit = Math.floor(0x1_0000_0000 / size) * size;
  for (;;) {
    const value = draw();
    if (!Number.isInteger(value) || value < 0 || value >= 0x1_0000_0000) throw new Error('Invalid random sample');
    if (value < limit) return value % size;
  }
}
export const rollDie = () => randomIndex(6) + 1;
