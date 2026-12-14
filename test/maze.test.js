import test from 'node:test';
import assert from 'node:assert/strict';
import { addLoops, exampleMap, generateMaze, MAZE_ALGORITHMS, scatterTerrain } from '../src/maze.js';
import { neighbors } from '../src/grid.js';
import { createRng } from '../src/rng.js';
import { search } from '../src/search.js';

const SIZES = [[3, 3], [5, 5], [7, 13], [21, 41], [10, 12], [8, 9], [41, 81], [99, 101]];

// Open cells, the edges between them, and how many are reachable from start.
function graphStats(cells, rows, cols, from) {
  let open = 0, edges = 0;
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    open++;
    for (const j of neighbors(i, rows, cols)) if (j > i && cells[j]) edges++;
  }
  const seen = new Set([from]), stack = [from];
  while (stack.length) {
    for (const j of neighbors(stack.pop(), rows, cols)) {
      if (cells[j] && !seen.has(j)) { seen.add(j); stack.push(j); }
    }
  }
  return { open, edges, reachable: seen.size };
}

for (const algorithm of Object.keys(MAZE_ALGORITHMS)) {
  test(`${algorithm}: perfect maze (connected, and a tree: edges = open cells - 1)`, () => {
    for (const [rows, cols] of SIZES) {
      for (let seed = 1; seed <= 5; seed++) {
        const { cells, start, goal } = generateMaze(rows, cols, { algorithm, rng: createRng(seed) });
        const { open, edges, reachable } = graphStats(cells, rows, cols, start);
        const label = `${rows}x${cols} seed ${seed}`;
        assert.equal(reachable, open, `${label}: not connected`);
        assert.equal(edges, open - 1, `${label}: has a loop`);
        assert.ok(cells[start] && cells[goal], label);
      }
    }
  });

  test(`${algorithm}: outer border is wall, every room is carved`, () => {
    for (const [rows, cols] of SIZES) {
      const { cells } = generateMaze(rows, cols, { algorithm, rng: createRng(9) });
      for (let c = 0; c < cols; c++) { assert.equal(cells[c], 0); assert.equal(cells[(rows - 1) * cols + c], 0); }
      for (let r = 0; r < rows; r++) { assert.equal(cells[r * cols], 0); assert.equal(cells[r * cols + cols - 1], 0); }
      for (let r = 1; r < rows - 1; r += 2) {
        for (let c = 1; c < cols - 1; c += 2) assert.equal(cells[r * cols + c], 1, `${rows}x${cols} room ${r},${c}`);
      }
    }
  });

  test(`${algorithm}: same seed gives the same maze, other seeds differ`, () => {
    const a = generateMaze(21, 21, { algorithm, rng: createRng(5) });
    const b = generateMaze(21, 21, { algorithm, rng: createRng(5) });
    const c = generateMaze(21, 21, { algorithm, rng: createRng(6) });
    assert.deepEqual(a, b);
    assert.notDeepEqual(a.cells, c.cells);
  });

  test(`${algorithm}: in a perfect maze all searches find the one route`, () => {
    const maze = generateMaze(31, 31, { algorithm, rng: createRng(11) });
    const grid = { rows: 31, cols: 31, ...maze };
    const paths = ['bfs', 'dijkstra', 'astar', 'greedy'].map(id => search(grid, id).path);
    for (const path of paths) assert.deepEqual(path, paths[0]);
  });
}

test('generators produce different mazes from the same seed', () => {
  const backtracker = generateMaze(21, 21, { algorithm: 'backtracker', rng: createRng(1) });
  const prim = generateMaze(21, 21, { algorithm: 'prim', rng: createRng(1) });
  assert.notDeepEqual(backtracker.cells, prim.cells);
});

test('rejects bad maze sizes and unknown generators', () => {
  for (const [rows, cols] of [[2, 5], [5, 2], [0, 0], [3.5, 5], [101, 100]]) {
    assert.throws(() => generateMaze(rows, cols));
  }
  assert.throws(() => generateMaze(5, 5, { algorithm: 'kruskal' }), /Unknown maze algorithm/);
});

test('addLoops opens walls between corridors without breaking connectivity', () => {
  const rows = 41, cols = 41;
  const maze = generateMaze(rows, cols, { rng: createRng(3) });
  const looped = addLoops(maze.cells, rows, cols, { rng: createRng(4), fraction: 0.2 });
  const before = graphStats(maze.cells, rows, cols, maze.start);
  const after = graphStats(looped, rows, cols, maze.start);
  assert.ok(after.edges - (after.open - 1) > 10, 'expected several loops');
  assert.equal(after.reachable, after.open);
  assert.equal(before.edges, before.open - 1, 'input must not be mutated');
  assert.deepEqual(addLoops(maze.cells, rows, cols, { rng: createRng(4), fraction: 0 }), maze.cells);
});

test('scatterTerrain only weights open cells, within range, without touching walls', () => {
  const rows = 21, cols = 21;
  const maze = generateMaze(rows, cols, { rng: createRng(8) });
  const weighted = scatterTerrain(maze.cells, rows, cols, { rng: createRng(2), density: 0.4 });
  let changed = 0;
  weighted.forEach((cost, i) => {
    if (maze.cells[i] === 0) assert.equal(cost, 0);
    else assert.ok(cost >= 1 && cost <= 9);
    if (cost !== maze.cells[i]) changed++;
  });
  const open = maze.cells.filter(Boolean).length;
  assert.ok(changed >= open * 0.35 && changed <= open * 0.6, `changed ${changed} of ${open}`);
  assert.deepEqual(scatterTerrain(maze.cells, rows, cols, { rng: createRng(2), density: 0 }), maze.cells);
});

test('example map: weighted searches go round the terrain band, BFS goes through it', () => {
  for (const [rows, cols] of [[15, 25], [21, 41], [41, 81]]) {
    const grid = { rows, cols, ...exampleMap(rows, cols) };
    const [bfs, dijkstra, astar] = ['bfs', 'dijkstra', 'astar'].map(id => search(grid, id));
    assert.ok(bfs.cost > dijkstra.cost, `${rows}x${cols}`);
    assert.ok(bfs.steps < dijkstra.steps, `${rows}x${cols}`);
    assert.equal(astar.cost, dijkstra.cost);
    assert.ok(astar.visited.length < dijkstra.visited.length / 2, `${rows}x${cols}`);
  }
  assert.throws(() => exampleMap(5, 5));
});
