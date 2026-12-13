// Seeded randomness and small numeric helpers. Every die the game rolls
// comes from one mulberry32 stream, so ?seed=N replays a battle exactly
// and screenshots can stage the same fight every time.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range(lo, hi) { return lo + next() * (hi - lo); },
    int(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    chance(pct) { return next() * 100 < pct; },
    pick(list) { return list[Math.floor(next() * list.length)]; },
  };
}

// Stable per-tile hash for decorative detail (grass tufts, stone cracks):
// the same tile always draws the same way, with no stored state.
export function hash2(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) +
    Math.imul(salt + 1, 974634211);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const keyOf = (x, y) => x + ',' + y;
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
