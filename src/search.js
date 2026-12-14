// Grid searches. Pure functions: no DOM, no globals, inputs are never mutated.
//
// Every search returns
//   { algorithm, found, path, visited, steps, cost, maxFrontier }
// path         cells from start to goal (empty when there is no route)
// visited      cells in the order they were expanded, for the page to animate
// steps        moves on the path (path.length - 1), or null
// cost         sum of entry costs along the path (the start is free), or null
// maxFrontier  the most entries the queue or heap held at once, a rough memory measure
//
// Moves are up, right, down, left. Entering a cell costs its value (1 to 9).

import { MinHeap } from './heap.js';
import { manhattan, neighbors, pathCost, validateGrid } from './grid.js';

export { neighbors, validateGrid } from './grid.js';

export const ALGORITHMS = Object.freeze([
  { id: 'bfs', name: 'Breadth-first search', short: 'BFS', optimal: 'fewest moves', weighted: false },
  { id: 'dijkstra', name: "Dijkstra's algorithm", short: 'Dijkstra', optimal: 'lowest cost', weighted: true },
  { id: 'astar', name: 'A* search', short: 'A*', optimal: 'lowest cost', weighted: true },
  { id: 'greedy', name: 'Greedy best-first search', short: 'Greedy', optimal: 'no', weighted: false },
]);

const SEARCHES = { bfs, dijkstra, astar, greedy };

export function search(grid, algorithm = 'dijkstra') {
  const run = Object.hasOwn(SEARCHES, algorithm) ? SEARCHES[algorithm] : null;
  if (!run) throw new Error(`Unknown algorithm "${algorithm}". Choose one of: ${Object.keys(SEARCHES).join(', ')}.`);
  validateGrid(grid);
  return run(grid);
}

export function bfs(grid) {
  const { rows, cols, cells, start, goal } = grid;
  const previous = new Int32Array(cells.length).fill(-1);
  const seen = new Uint8Array(cells.length);
  const queue = [start], visited = [];
  seen[start] = 1;
  let head = 0, maxFrontier = 1;
  while (head < queue.length) {
    const current = queue[head++];
    visited.push(current);
    if (current === goal) break;
    for (const next of neighbors(current, rows, cols)) {
      if (cells[next] === 0 || seen[next]) continue;
      seen[next] = 1;
      previous[next] = current;
      queue.push(next);
    }
    maxFrontier = Math.max(maxFrontier, queue.length - head);
  }
  return finish('bfs', grid, previous, visited, maxFrontier);
}

export function dijkstra(grid) {
  return bestFirst('dijkstra', grid, g => [g, 0]);
}

// f = g + h. Ties on f go to the cell with the smaller h (closer to the goal),
// which trims the exploration on open maps without changing the path cost.
export function astar(grid) {
  const { cols, goal } = grid;
  return bestFirst('astar', grid, (g, cell) => {
    const h = manhattan(cell, goal, cols);
    return [g + h, h];
  });
}

// Greedy best-first only looks at h. It is usually quick but not optimal,
// and it ignores terrain cost when choosing what to expand next.
export function greedy(grid) {
  const { cols, goal } = grid;
  return bestFirst('greedy', grid, (g, cell) => [manhattan(cell, goal, cols), 0], { relax: false });
}

// Shared loop for the heap-based searches. priority(g, cell) returns [key, tie].
// relax true (Dijkstra, A*): a cell is pushed again whenever a cheaper route to it
// turns up, and stale heap entries are skipped when popped (lazy deletion).
// relax false (Greedy): a cell keeps the parent it was first discovered from.
function bestFirst(name, grid, priority, { relax = true } = {}) {
  const { rows, cols, cells, start, goal } = grid;
  const g = new Float64Array(cells.length).fill(Infinity);
  const previous = new Int32Array(cells.length).fill(-1);
  const closed = new Uint8Array(cells.length);
  const heap = new MinHeap();
  const visited = [];
  g[start] = 0;
  heap.push(start, ...priority(0, start));
  let maxFrontier = 1;
  while (!heap.isEmpty()) {
    const current = heap.pop();
    if (closed[current]) continue;
    closed[current] = 1;
    visited.push(current);
    if (current === goal) break;
    for (const next of neighbors(current, rows, cols)) {
      if (cells[next] === 0 || closed[next]) continue;
      const nextG = g[current] + cells[next];
      if (relax ? nextG < g[next] : g[next] === Infinity) {
        g[next] = nextG;
        previous[next] = current;
        heap.push(next, ...priority(nextG, next));
      }
    }
    if (heap.size > maxFrontier) maxFrontier = heap.size;
  }
  return finish(name, grid, previous, visited, maxFrontier);
}

function finish(algorithm, { cells, start, goal }, previous, visited, maxFrontier) {
  if (visited.at(-1) !== goal) {
    return { algorithm, found: false, path: [], visited, steps: null, cost: null, maxFrontier };
  }
  const path = [goal];
  while (path.at(-1) !== start) path.push(previous[path.at(-1)]);
  path.reverse();
  return { algorithm, found: true, path, visited, steps: path.length - 1, cost: pathCost(path, cells), maxFrontier };
}

// Runs each algorithm on the same grid and times it. The time is the median of a
// few runs, because one run on a small grid is close to the clock's resolution.
export function compareAlgorithms(grid, ids = ALGORITHMS.map(a => a.id),
  { repeats = 5, now = () => performance.now() } = {}) {
  return ids.map(id => {
    let result;
    const times = [];
    for (let i = 0; i < repeats; i++) {
      const t0 = now();
      result = search(grid, id);
      times.push(now() - t0);
    }
    times.sort((a, b) => a - b);
    return { ...result, ms: times[Math.floor(times.length / 2)] };
  });
}
