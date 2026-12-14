# Pathfinder Lab

[![Tests](https://github.com/Aye-Shun/pathfinder-lab/actions/workflows/test.yml/badge.svg)](https://github.com/Aye-Shun/pathfinder-lab/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Draw a map, then watch BFS, Dijkstra, A* and Greedy best-first search find their way across it, one explored cell at a time. A comparison table puts the four side by side on the same map.

**[Live demo](https://aye-shun.github.io/pathfinder-lab/)** · plain JavaScript modules, no dependencies, no build step.

![The four searches on the example map](docs/algorithms.svg)

*The four searches on the map the demo opens with. This picture is drawn from the real search code by `npm run preview`; it isn't a screenshot of the page.*

## What you can do

- **Watch the search.** Explored cells fill in the order the algorithm expanded them, then the route draws. There's a speed slider and a skip button.
- **Compare.** *Compare all* runs every algorithm on the current map and fills a table with path length, path cost, cells explored, peak frontier size and time.
- **Draw.** Drag to paint walls or terrain (cost 2 to 9) with a mouse, pen or finger. Drag the start and goal around. After a search, the route updates live as you edit.
- **Generate.** Random mazes (recursive backtracker or randomized Prim's), optionally with loops so there's more than one route, and scattered terrain.
- **Switch weights off** to see that BFS, Dijkstra and A* agree when every step costs the same.
- **Grid sizes** from 15 × 25 up to 41 × 81.
- **Keyboard:** the map is a single tab stop. Arrow keys move, <kbd>Space</kbd> paints, <kbd>S</kbd> and <kbd>G</kbd> place the start and goal, <kbd>Shift</kbd> + arrow paints as you move.
- Light and dark themes (follows your system until you pick one). Animation is off by default if your system asks for reduced motion.

## The algorithms

Moves go up, right, down or left. Entering a cell costs its value: 1 for open ground, 2 to 9 for terrain. The start is free and walls can't be entered.

- **Breadth-first search** uses a FIFO queue, so it explores in rings of equal move count. It finds the fewest moves and ignores terrain cost.
- **Dijkstra's algorithm** always expands the cheapest cell found so far, using a binary min-heap. It finds the lowest-cost route but spreads out in every direction.
- **A\*** is Dijkstra with the heap ordered by *f = g + h*, where *g* is the cost so far and *h* is the Manhattan distance to the goal. Every step costs at least 1 and each move changes the Manhattan distance by at most 1, so *h* never overestimates (admissible) and never drops by more than a step costs (consistent). That's what lets A* close a cell the first time it's popped and still return the cheapest route. Ties on *f* go to the cell closer to the goal, which trims exploration on open maps.
- **Greedy best-first search** orders the heap by *h* alone. It heads straight for the goal and often explores very little, but it makes no promise about cost: on the example map it walks straight through the expensive band.

| Algorithm | Frontier | Time (worst case) | Space | Finds | Uses terrain cost |
|---|---|---|---|---|---|
| BFS | FIFO queue | O(V) | O(V) | fewest moves | no |
| Dijkstra | binary heap | O(V log V) | O(V) | lowest cost | yes |
| A* (Manhattan) | binary heap | O(V log V), usually far fewer cells | O(V) | lowest cost | yes |
| Greedy best-first | binary heap | O(V log V) | O(V) | a route, not the best one | no |

*V* is the number of cells. On a 4-way grid each cell has at most 4 neighbours, so E ≤ 4V and O((V + E) log V) is O(V log V).

The heap uses lazy deletion: when a cheaper route to a cell turns up, the cell is pushed again and the stale entry is skipped when it's popped. That keeps the heap simple (no decrease-key) at the cost of up to E extra entries, which is why the *peak frontier* column can be larger for A* than for BFS.

## How it's built

```
index.html            the page
src/app.js            drawing, animation, pointer and keyboard input (the only file that touches the DOM)
src/search.js         BFS, Dijkstra, A*, Greedy, and compareAlgorithms() for timing
src/heap.js           binary min-heap with a tie-breaker and stable ordering
src/grid.js           grid validation, neighbours, Manhattan distance, line drawing
src/maze.js           maze generators, loops, terrain scatter, the example map
src/rng.js            small seeded random number generator (mulberry32)
src/style.css         layout and light/dark themes
test/                 node:test suites
scripts/              benchmark and the README picture
.github/workflows/    tests on Node 22 and 24; deploy to GitHub Pages
```

A grid is a plain object, `{ rows, cols, cells, start, goal }`, with `cells` a flat array of costs (0 is a wall). Every search takes one and returns

```js
{ algorithm, found, path, visited, steps, cost, maxFrontier }
```

where `visited` is the expansion order. The page doesn't animate the algorithm itself; it runs the search to completion and then replays `visited` and `path` at the chosen speed. That keeps the search code pure and testable, and the timing in the table isn't distorted by drawing.

## Run it locally

From this folder, with Python 3:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Go to <http://127.0.0.1:8000>. Opening `index.html` directly won't load the JavaScript modules.

## Tests

With Node 22 or newer:

```sh
npm test
```

No `npm install` is needed. The suites cover:

- **Heap:** pops come out sorted, the heap property holds after every push and pop, ties come out in insertion order, and 5,000 random interleaved operations match a sorted-array model.
- **Searches against a reference:** on 400 random grids from a fixed seed, Dijkstra's cost matches a brute-force Bellman-Ford style relaxation and BFS matches the minimum move count.
- **A\* optimality:** A* returns the same cost as Dijkstra on every one of those grids, and only ever expands cells whose true cost from the start plus *h* is at most the optimal cost.
- **Greedy:** finds a route whenever one exists, never cheaper than the optimum, and a hand-built case where it is fooled.
- **Edge cases:** unreachable goals, a goal sealed in by walls, start equal to goal, single-row corridors, the largest allowed grid, malformed input, unknown algorithm names, inputs left unmutated.
- **Mazes:** both generators produce perfect mazes (every open cell reachable, exactly one fewer passage than open cells) at odd and even sizes, and the same seed gives the same maze.
- **The page:** every module parses, and the files, imports and element ids the page uses all exist.

## Benchmarks

```sh
npm run bench
```

prints the median time of each search on three 100 × 100 maps. One run with Node 22 in a Linux container:

| Map | Algorithm | Cost | Cells explored | ms |
|---|---|---|---|---|
| open | BFS | 198 | 10,000 | 0.87 |
| open | Dijkstra | 198 | 10,000 | 1.71 |
| open | A* | 198 | 199 | 0.32 |
| weighted terrain | BFS | 496 | 10,000 | 0.60 |
| weighted terrain | Dijkstra | 228 | 10,000 | 2.30 |
| weighted terrain | A* | 228 | 6,728 | 2.19 |
| maze with loops | Dijkstra | 198 | 5,404 | 1.12 |
| maze with loops | A* | 198 | 1,173 | 0.33 |

On heavy terrain the Manhattan estimate is weak (it assumes every remaining step costs 1), so A* saves less. Compared with the earlier linear-scan Dijkstra in this repo's history, the heap version was about twice as fast on these 100 × 100 maps; the gap grows with the size of the frontier.

## Design notes

- **DOM cells, not a canvas.** Each cell is an element so the map can be a real ARIA grid with keyboard focus, and only cells that change are touched while animating. The largest preset is 3,321 cells; much beyond that a canvas would be the better choice. Screen reader support is basic: the focused cell announces its position and contents.
- **Painting fills gaps.** Fast drags skip cells between pointer events, so strokes are filled in with Bresenham's line algorithm.
- **Deterministic.** Neighbour order is fixed and the heap breaks ties by insertion order, so the same map always gives the same exploration. Mazes report their seed.
- **Times are rough.** The table shows the median of a few runs in your browser, including input validation. Small grids finish in well under a millisecond, close to the timer's resolution.
- **Limits.** No diagonal moves. The map lives in memory only; refreshing resets it. The search module accepts up to 10,000 cells.

## Deploying

`.github/workflows/pages.yml` runs the tests and publishes `index.html`, `src/` and the license to GitHub Pages on every push to `main`. In the repository settings, Pages needs its source set to **GitHub Actions**.

[MIT](LICENSE)
