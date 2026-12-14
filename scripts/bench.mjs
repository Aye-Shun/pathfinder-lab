// Rough timing of each search on a few 100 x 100 maps (the largest allowed).
// Numbers depend on the machine; the point is the relative picture.
import { addLoops, generateMaze, scatterTerrain } from '../src/maze.js';
import { ALGORITHMS, compareAlgorithms } from '../src/search.js';
import { createRng } from '../src/rng.js';

const rows = 100, cols = 100, rng = createRng(2026);
const open = { rows, cols, cells: Array(rows * cols).fill(1), start: 0, goal: rows * cols - 1 };
const weighted = { ...open, cells: scatterTerrain(open.cells, rows, cols, { rng, density: 0.5 }) };
const maze = generateMaze(99, 99, { rng });
const looped = { rows: 99, cols: 99, ...maze, cells: addLoops(maze.cells, 99, 99, { rng, fraction: 0.2 }) };

const rowsOut = [];
for (const [name, grid] of [['open', open], ['weighted terrain', weighted], ['maze with loops', looped]]) {
  for (const r of compareAlgorithms(grid, ALGORITHMS.map(a => a.id), { repeats: 25 })) {
    rowsOut.push({ map: name, algorithm: r.algorithm, cost: r.cost, visited: r.visited.length, ms: Number(r.ms.toFixed(2)) });
  }
}
console.table(rowsOut);
