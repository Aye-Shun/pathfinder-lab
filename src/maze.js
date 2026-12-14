// Maze and terrain generators. Pure: they take a seeded rng (see rng.js) and
// return new arrays, so a maze can be rebuilt from its seed.
//
// Mazes use the usual "rooms at odd coordinates" layout: every cell with an odd
// row and odd column is a room, walls sit between rooms, and carving a passage
// opens the wall cell between two rooms. Both generators build a spanning tree
// over the rooms, so the result is a perfect maze: every open cell is reachable
// and there is exactly one route between any two of them.

import { createRng, randomInt, shuffle } from './rng.js';
import { MAX_CELLS, toIndex } from './grid.js';

export const MAZE_ALGORITHMS = Object.freeze({
  backtracker: 'Recursive backtracker',
  prim: "Randomized Prim's",
});

const STEPS = [[-2, 0], [0, 2], [2, 0], [0, -2]];

export function generateMaze(rows, cols, { algorithm = 'backtracker', rng = createRng(Date.now()) } = {}) {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 3 || cols < 3 || rows * cols > MAX_CELLS) {
    throw new Error('A maze needs at least 3 rows and 3 columns, and at most 10,000 cells.');
  }
  if (!Object.hasOwn(MAZE_ALGORITHMS, algorithm)) throw new Error(`Unknown maze algorithm "${algorithm}".`);
  const cells = new Array(rows * cols).fill(0);
  // Rooms are odd coordinates that leave the outer border as wall.
  const lastRow = rows % 2 === 0 ? rows - 3 : rows - 2;
  const lastCol = cols % 2 === 0 ? cols - 3 : cols - 2;
  const isRoom = (r, c) => r >= 1 && c >= 1 && r <= lastRow && c <= lastCol;
  const open = (r, c) => { cells[toIndex(r, c, cols)] = 1; };
  const carve = (r, c, nr, nc) => { open((r + nr) / 2, (c + nc) / 2); open(nr, nc); };

  if (algorithm === 'backtracker') {
    // Depth-first search with an explicit stack (no recursion limit on big grids).
    const stack = [[1, 1]];
    open(1, 1);
    while (stack.length) {
      const [r, c] = stack.at(-1);
      const options = STEPS.map(([dr, dc]) => [r + dr, c + dc])
        .filter(([nr, nc]) => isRoom(nr, nc) && cells[toIndex(nr, nc, cols)] === 0);
      if (options.length === 0) { stack.pop(); continue; }
      const [nr, nc] = options[randomInt(rng, options.length)];
      carve(r, c, nr, nc);
      stack.push([nr, nc]);
    }
  } else {
    // Prim's: grow the tree from one room, each time joining a random frontier
    // room to a random neighbour that is already in the tree.
    const frontier = [], inFrontier = new Set();
    const addFrontier = (r, c) => {
      for (const [dr, dc] of STEPS) {
        const nr = r + dr, nc = c + dc, key = toIndex(nr, nc, cols);
        if (isRoom(nr, nc) && cells[key] === 0 && !inFrontier.has(key)) {
          inFrontier.add(key);
          frontier.push([nr, nc]);
        }
      }
    };
    open(1, 1);
    addFrontier(1, 1);
    while (frontier.length) {
      const pick = randomInt(rng, frontier.length);
      const [r, c] = frontier[pick];
      frontier[pick] = frontier.at(-1);
      frontier.pop();
      const linked = shuffle(rng, STEPS.map(([dr, dc]) => [r + dr, c + dc]))
        .find(([nr, nc]) => isRoom(nr, nc) && cells[toIndex(nr, nc, cols)] === 1);
      carve(linked[0], linked[1], r, c);
      addFrontier(r, c);
    }
  }
  return { cells, start: toIndex(1, 1, cols), goal: toIndex(lastRow, lastCol, cols) };
}

// Scatters patches of weighted terrain over open cells. Walls stay walls.
// density is roughly the share of open cells that end up weighted.
export function scatterTerrain(cells, rows, cols, { rng = createRng(Date.now()), density = 0.3, minCost = 2, maxCost = 9 } = {}) {
  const out = Array.from(cells);
  const target = Math.round(out.filter(cost => cost > 0).length * density);
  let painted = 0, guard = 0;
  while (painted < target && guard++ < 10_000) {
    const centerR = randomInt(rng, rows), centerC = randomInt(rng, cols);
    const radius = 1 + randomInt(rng, 3);
    const cost = minCost + randomInt(rng, maxCost - minCost + 1);
    for (let r = centerR - radius; r <= centerR + radius; r++) {
      for (let c = centerC - radius; c <= centerC + radius; c++) {
        if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
        if (Math.abs(r - centerR) + Math.abs(c - centerC) > radius) continue;
        const i = toIndex(r, c, cols);
        if (out[i] === 1) { out[i] = cost; painted++; }
      }
    }
  }
  return out;
}

// Knocks out a share of the walls that sit between two open cells, turning a
// perfect maze into one with loops. Loops are what make weighted searches
// interesting: with only one route, every algorithm returns the same path.
export function addLoops(cells, rows, cols, { rng = createRng(Date.now()), fraction = 0.1 } = {}) {
  const out = Array.from(cells);
  const candidates = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const i = toIndex(r, c, cols);
      if (out[i] !== 0) continue;
      const across = out[i - 1] > 0 && out[i + 1] > 0 && out[i - cols] === 0 && out[i + cols] === 0;
      const down = out[i - cols] > 0 && out[i + cols] > 0 && out[i - 1] === 0 && out[i + 1] === 0;
      if (across || down) candidates.push(i);
    }
  }
  shuffle(rng, candidates);
  for (const i of candidates.slice(0, Math.round(candidates.length * fraction))) out[i] = 1;
  return out;
}

// The map the page opens with, scaled to any size: a band of expensive terrain
// straight between start and goal, and a wall with two gaps, one through the
// band and one a few rows below it. BFS goes straight through the band;
// Dijkstra and A* go round it.
export function exampleMap(rows, cols) {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 7 || cols < 9 || rows * cols > MAX_CELLS) {
    throw new Error('The example needs at least 7 rows and 9 columns.');
  }
  const cells = new Array(rows * cols).fill(1);
  const mid = Math.floor(rows / 2), margin = Math.max(1, Math.floor(cols * 0.12));
  const start = toIndex(mid, margin, cols), goal = toIndex(mid, cols - 1 - margin, cols);
  for (let c = margin + 2; c < cols - margin - 2; c++) cells[toIndex(mid, c, cols)] = 5;
  const wallCol = Math.floor(cols / 2);
  for (let r = 1; r < rows - 1; r++) if (r !== mid && r !== mid + 3) cells[toIndex(r, wallCol, cols)] = 0;
  return { cells, start, goal };
}
