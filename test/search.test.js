import test from 'node:test';
import assert from 'node:assert/strict';
import { ALGORITHMS, compareAlgorithms, neighbors, search } from '../src/search.js';
import { isValidPath } from './helpers/reference.js';

const make = (rows, cols, cells, start = 0, goal = cells.length - 1) => ({ rows, cols, cells, start, goal });
const ALL = ALGORITHMS.map(a => a.id);

test('neighbors never wrap rows', () => {
  assert.deepEqual(neighbors(2, 2, 3), [5, 1]);
  assert.deepEqual(neighbors(0, 2, 3), [1, 3]);
  assert.deepEqual(neighbors(4, 3, 3), [1, 5, 7, 3]);
  assert.deepEqual(neighbors(0, 1, 1), []);
});

test('every search finds a shortest path on uniform terrain', () => {
  for (const algorithm of ALL) {
    const result = search(make(3, 3, Array(9).fill(1)), algorithm);
    assert.equal(result.algorithm, algorithm);
    assert.equal(result.steps, 4, algorithm); assert.equal(result.cost, 4, algorithm);
    assert.equal(result.path[0], 0); assert.equal(result.path.at(-1), 8);
  }
});

test('Dijkstra and A* take a longer route when it is cheaper; BFS and Greedy do not', () => {
  const grid = make(2, 4, [1, 9, 9, 1, 1, 1, 1, 1], 0, 3);
  for (const algorithm of ['bfs', 'greedy']) {
    const result = search(grid, algorithm);
    assert.equal(result.steps, 3, algorithm); assert.equal(result.cost, 19, algorithm);
  }
  for (const algorithm of ['dijkstra', 'astar']) {
    const result = search(grid, algorithm);
    assert.equal(result.steps, 5, algorithm); assert.equal(result.cost, 5, algorithm);
  }
});

test('default algorithm is Dijkstra', () => {
  assert.equal(search(make(1, 2, [1, 1])).algorithm, 'dijkstra');
});

test('walls block routes and never enter the exploration', () => {
  for (const algorithm of ALL) {
    const result = search(make(2, 3, [1, 0, 1, 1, 0, 1]), algorithm);
    assert.equal(result.found, false); assert.deepEqual(result.path, []);
    assert.deepEqual(result.visited, [0, 3]); assert.equal(result.cost, null); assert.equal(result.steps, null);
  }
});

test('unreachable goal: every search explores exactly the start\'s region', () => {
  // A wall column splits a 5x5 grid; the goal is on the far side.
  const cells = Array(25).fill(1);
  for (let row = 0; row < 5; row++) cells[row * 5 + 2] = 0;
  for (const algorithm of ALL) {
    const result = search(make(5, 5, cells, 0, 24), algorithm);
    assert.equal(result.found, false);
    assert.deepEqual([...result.visited].sort((a, b) => a - b),
      [0, 1, 5, 6, 10, 11, 15, 16, 20, 21], algorithm);
  }
});

test('goal sealed in by walls on an otherwise open grid', () => {
  const cells = Array(16).fill(1);
  cells[11] = 0; cells[14] = 0; // goal 15 has neighbors 11 and 14 only
  for (const algorithm of ALL) {
    const result = search(make(4, 4, cells, 0, 15), algorithm);
    assert.equal(result.found, false);
    assert.equal(result.visited.length, 13, algorithm);
  }
});

test('start equal to goal needs no move or cost', () => {
  for (const algorithm of ALL) {
    const { maxFrontier, ...result } = search(make(1, 1, [9]), algorithm);
    assert.deepEqual(result, { algorithm, found: true, path: [0], visited: [0], steps: 0, cost: 0 });
    assert.equal(maxFrontier, 1);
  }
});

test('single-row corridor', () => {
  for (const algorithm of ALL) {
    const result = search(make(1, 6, [1, 2, 3, 4, 5, 6], 5, 0), algorithm);
    assert.deepEqual(result.path, [5, 4, 3, 2, 1, 0]);
    assert.equal(result.cost, 5 + 4 + 3 + 2 + 1);
  }
});

test('weighted search selects the cheapest available approach', () => {
  const grid = make(3, 3, [1, 8, 1, 1, 1, 1, 1, 9, 1], 0, 2);
  assert.equal(search(grid).cost, 4);
  assert.equal(search(grid, 'astar').cost, 4);
});

test('A* expands fewer cells than Dijkstra on an open grid', () => {
  const grid = make(20, 20, Array(400).fill(1), 0, 399);
  const dijkstra = search(grid, 'dijkstra'), astar = search(grid, 'astar');
  assert.equal(astar.cost, dijkstra.cost);
  assert.ok(astar.visited.length < dijkstra.visited.length / 4,
    `A* visited ${astar.visited.length}, Dijkstra ${dijkstra.visited.length}`);
});

test('Greedy can be fooled into a costlier route than A*', () => {
  // Straight line to the goal runs through expensive terrain; a detour is cheap.
  const cells = [
    1, 1, 1, 1, 1,
    1, 9, 9, 9, 1,
    1, 1, 1, 1, 1,
  ];
  const grid = make(3, 5, cells, 5, 9);
  assert.equal(search(grid, 'astar').cost, 6);
  assert.equal(search(grid, 'greedy').cost, 28);
});

test('visited lists each cell once, starts at start, ends at goal when found', () => {
  const cells = [1, 0, 1, 1, 1, 5, 1, 1, 1, 1, 1, 1];
  for (const algorithm of ALL) {
    const result = search(make(3, 4, cells), algorithm);
    assert.equal(new Set(result.visited).size, result.visited.length);
    assert.equal(result.visited[0], 0); assert.equal(result.visited.at(-1), 11);
    for (const cell of result.path) assert.ok(result.visited.includes(cell));
  }
});

test('path consists of adjacent walkable cells; inputs remain unchanged', () => {
  const grid = make(3, 4, [1, 0, 1, 1, 1, 5, 1, 1, 1, 1, 1, 1]);
  const snapshot = structuredClone(grid);
  for (const algorithm of ALL) {
    const result = search(grid, algorithm);
    assert.ok(isValidPath(grid, result.path), algorithm);
  }
  assert.deepEqual(grid, snapshot);
});

test('results are deterministic', () => {
  const grid = make(6, 6, Array.from({ length: 36 }, (_, i) => (i * 7) % 5 === 0 && i !== 0 && i !== 35 ? 0 : 1 + (i % 4)));
  for (const algorithm of ALL) assert.deepEqual(search(grid, algorithm), search(grid, algorithm));
});

test('handles the largest allowed grid', () => {
  const grid = make(100, 100, Array(10_000).fill(1));
  for (const algorithm of ALL) assert.equal(search(grid, algorithm).steps, 198);
});

test('rejects malformed grids and unknown algorithms', () => {
  const bad = [make(0, 2, []), make(1, 2, [1]), make(1, 2, [1, -1]), make(1, 2, [1, 0]),
    make(1, 2, [1, 1], -1), make(1, 2, Array(2)), make(1, 2, [1, 10]), make(1, 2, [1, 1.5]),
    make(1, 2, [1, 1], 0, 2), make(101, 100, Array(10_100).fill(1))];
  for (const algorithm of ALL) for (const grid of bad) assert.throws(() => search(grid, algorithm));
  for (const name of ['astarr', '', 'toString', '__proto__', undefined]) {
    assert.throws(() => search(make(1, 1, [1]), name === undefined ? null : name), /Unknown algorithm/);
  }
});

test('compareAlgorithms runs each algorithm and reports a median time', () => {
  // A fake clock: each run takes 1, 3, then 2 ms, so the median is 2.
  const durations = [1, 3, 2, 1, 3, 2];
  let clock = 0, started = false;
  const now = () => (started = !started) ? clock : (clock += durations.shift());
  const rows = compareAlgorithms(make(3, 3, Array(9).fill(1)), ['bfs', 'astar'], { repeats: 3, now });
  assert.deepEqual(rows.map(r => r.algorithm), ['bfs', 'astar']);
  for (const row of rows) { assert.equal(row.cost, 4); assert.equal(row.ms, 2); }
  assert.equal(compareAlgorithms(make(1, 1, [1])).length, ALL.length);
});
