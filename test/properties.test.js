// Property-style tests: hundreds of random grids from a fixed seed, checked
// against slow reference implementations. A failure prints the seed and index.
import test from 'node:test';
import assert from 'node:assert/strict';
import { search } from '../src/search.js';
import { manhattan } from '../src/grid.js';
import { isValidPath, randomGrids, referenceCosts } from './helpers/reference.js';

const SEED = 20261214;
const grids = randomGrids(SEED, 400);

test('Dijkstra cost matches a brute-force reference on random grids', () => {
  grids.forEach((grid, n) => {
    const expected = referenceCosts(grid)[grid.goal];
    const result = search(grid, 'dijkstra');
    assert.equal(result.found, expected !== Infinity, `grid #${n}`);
    if (result.found) {
      assert.equal(result.cost, expected, `grid #${n}`);
      assert.ok(isValidPath(grid, result.path), `grid #${n}`);
    }
  });
});

test('A* cost equals Dijkstra cost on random grids (Manhattan is admissible)', () => {
  let reachable = 0;
  grids.forEach((grid, n) => {
    const astar = search(grid, 'astar'), dijkstra = search(grid, 'dijkstra');
    assert.equal(astar.found, dijkstra.found, `grid #${n}`);
    assert.equal(astar.cost, dijkstra.cost, `grid #${n}`);
    if (astar.found) { reachable++; assert.ok(isValidPath(grid, astar.path), `grid #${n}`); }
  });
  assert.ok(reachable > 150, `only ${reachable} reachable grids; the generator is too wall-heavy`);
});

test('A* only expands cells whose true cost-from-start plus h is at most the optimal cost', () => {
  grids.forEach((grid, n) => {
    const result = search(grid, 'astar');
    if (!result.found) return;
    const g = referenceCosts(grid);
    for (const cell of result.visited) {
      assert.ok(g[cell] + manhattan(cell, grid.goal, grid.cols) <= result.cost, `grid #${n}, cell ${cell}`);
    }
  });
});

test('A* never expands more cells than Dijkstra in total', () => {
  let astar = 0, dijkstra = 0;
  for (const grid of grids) {
    astar += search(grid, 'astar').visited.length;
    dijkstra += search(grid, 'dijkstra').visited.length;
  }
  assert.ok(astar <= dijkstra, `A* ${astar} vs Dijkstra ${dijkstra}`);
});

test('BFS returns the minimum number of moves', () => {
  grids.forEach((grid, n) => {
    const expected = referenceCosts(grid, { unit: true })[grid.goal];
    const result = search(grid, 'bfs');
    assert.equal(result.steps ?? Infinity, expected, `grid #${n}`);
    if (result.found) assert.ok(isValidPath(grid, result.path), `grid #${n}`);
  });
});

test('on unweighted grids BFS, Dijkstra and A* agree on cost', () => {
  for (const grid of randomGrids(SEED + 1, 150, { terrainRate: 0 })) {
    const costs = ['bfs', 'dijkstra', 'astar'].map(id => search(grid, id).cost);
    assert.equal(new Set(costs).size, 1);
  }
});

test('Greedy finds a valid route whenever one exists, never cheaper than optimal', () => {
  grids.forEach((grid, n) => {
    const greedy = search(grid, 'greedy'), dijkstra = search(grid, 'dijkstra');
    assert.equal(greedy.found, dijkstra.found, `grid #${n}`);
    if (greedy.found) {
      assert.ok(isValidPath(grid, greedy.path), `grid #${n}`);
      assert.ok(greedy.cost >= dijkstra.cost, `grid #${n}`);
    }
  });
});

test('when the goal is unreachable every search explores the whole reachable region', () => {
  let checked = 0;
  for (const grid of grids) {
    const costs = referenceCosts(grid);
    if (costs[grid.goal] !== Infinity) continue;
    const reach = costs.filter(d => d !== Infinity).length;
    checked++;
    for (const id of ['bfs', 'dijkstra', 'astar', 'greedy']) {
      assert.equal(search(grid, id).visited.length, reach);
    }
  }
  assert.ok(checked > 10, `only ${checked} unreachable grids were generated`);
});
