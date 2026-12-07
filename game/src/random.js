// A tiny seeded random source so screenshot scenes can be staged deterministically.
// Gameplay code calls rng() instead of Math.random; shot mode seeds it, live play
// seeds it from the clock. Visual-only jitter (crowd bob, confetti) may use Math.random.

let state = 1;

/** Seed the generator with any 32-bit integer. */
export function seedRandom(seed) {
  state = (seed >>> 0) || 1;
}

/** Next pseudo-random number in [0, 1). Mulberry32. */
export function rng() {
  state |= 0;
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A random number in [min, max). */
export function rngRange(min, max) {
  return min + (max - min) * rng();
}

/** Pick one element of an array. */
export function rngPick(list) {
  return list[Math.floor(rng() * list.length)];
}

/** Clamp a value into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Angle from (ax, ay) toward (bx, by). */
export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
