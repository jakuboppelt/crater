// Seeded random numbers and simple value noise (deterministic per seed).

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rng = () => number;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** 1D value noise, returns -1..1 */
export function makeNoise1D(rng: Rng, size = 512) {
  const v = Array.from({ length: size }, () => rng() * 2 - 1);
  return (x: number) => {
    const xi = Math.floor(x);
    const t = smooth(x - xi);
    const a = v[((xi % size) + size) % size];
    const b = v[(((xi + 1) % size) + size) % size];
    return a + (b - a) * t;
  };
}

/** 2D value noise, returns -1..1 */
export function makeNoise2D(rng: Rng, size = 256) {
  const v = Array.from({ length: size * size }, () => rng() * 2 - 1);
  const at = (x: number, y: number) =>
    v[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const tx = smooth(x - xi);
    const ty = smooth(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * tx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * tx;
    return a + (b - a) * ty;
  };
}
