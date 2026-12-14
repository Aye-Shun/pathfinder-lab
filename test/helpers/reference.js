// Slow, obviously-correct reference implementations used to check the real ones.
import { neighbors } from '../../src/grid.js';
import { createRng } from '../../src/rng.js';

// Bellman-Ford style relaxation until nothing changes: O(V * E), but hard to get wrong.
export function referenceCosts(grid, { unit = false } = {}) {
  const { rows, cols, cells, start } = grid;
  const dist = Array(cells.length).fill(Infinity);
  dist[start] = 0;
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < cells.length; i++) {
      if (dist[i] === Infinity) continue;
      for (const next of neighbors(i, rows, cols)) {
        if (cells[next] === 0) continue;
        const candidate = dist[i] + (unit ? 1 : cells[next]);
        if (candidate < dist[next]) { dist[next] = candidate; changed = true; }
      }
    }
  }
  return dist;
}

export function isValidPath(grid, path) {
  const { rows, cols, cells, start, goal } = grid;
  if (path[0] !== start || path.at(-1) !== goal) return false;
  if (new Set(path).size !== path.length) return false;
  for (let i = 1; i < path.length; i++) {
    if (cells[path[i]] === 0 || !neighbors(path[i - 1], rows, cols).includes(path[i])) return false;
  }
  return true;
}

// Random grid with walls and terrain. Start and goal are always open.
export function randomGrid(rng, { maxRows = 14, maxCols = 14, wallRate = 0.28, terrainRate = 0.35 } = {}) {
  const rows = 1 + Math.floor(rng() * maxRows), cols = 1 + Math.floor(rng() * maxCols);
  const cells = Array.from({ length: rows * cols }, () => {
    const roll = rng();
    if (roll < wallRate) return 0;
    if (roll < wallRate + terrainRate) return 2 + Math.floor(rng() * 8);
    return 1;
  });
  const start = Math.floor(rng() * cells.length), goal = Math.floor(rng() * cells.length);
  cells[start] ||= 1;
  cells[goal] ||= 1;
  return { rows, cols, cells, start, goal };
}

export function randomGrids(seed, count, options) {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => randomGrid(rng, options));
}
