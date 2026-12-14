// mulberry32: a tiny seeded PRNG. Not for cryptography, but fast and
// reproducible, so a maze or a test case can be rebuilt from its seed.
export function createRng(seed = 1) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer in [0, max).
export function randomInt(rng, max) {
  return Math.floor(rng() * max);
}

export function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
