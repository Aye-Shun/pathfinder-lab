// Page code: drawing, animation and controls. All search and maze logic lives in
// the pure modules this file imports, which is what the tests cover.

import { ALGORITHMS, compareAlgorithms } from './search.js';
import { addLoops, exampleMap, generateMaze, scatterTerrain } from './maze.js';
import { createRng } from './rng.js';
import { lineCells, toIndex, toRowCol } from './grid.js';

const SIZES = { small: [15, 25], medium: [21, 41], large: [31, 61], xl: [41, 81] };
const SPEEDS = [5, 15, 40, 100, 250, 600, 1500, 4000]; // explored cells per second
const NOTES = {
  astar: 'Dijkstra plus a Manhattan-distance estimate of what is left. Same lowest cost, usually far fewer cells explored.',
  dijkstra: 'Always expands the cheapest cell found so far. Lowest cost, but it spreads out in every direction.',
  bfs: 'Explores in rings of equal move count. Fewest moves; ignores terrain cost.',
  greedy: 'Heads for whatever looks closest to the goal. Often quick, but the route can be long or expensive.',
};
const NAMES = Object.fromEntries(ALGORITHMS.map(a => [a.id, a.short]));
const EMPTY_TABLE = 'Run a search or press Compare all to fill this in.';

const $ = selector => document.querySelector(selector);
const ui = {
  grid: $('#grid'), status: $('#status'), progress: $('#progress'),
  algorithm: $('#algorithm'), algorithmNote: $('#algorithm-note'),
  animate: $('#animate'), skip: $('#skip'), speed: $('#speed'), speedOut: $('#speed-out'),
  terrainCost: $('#terrain-cost'), terrainCostOut: $('#terrain-cost-out'), weighted: $('#weighted'),
  mazeAlgorithm: $('#maze-algorithm'), mazeLoops: $('#maze-loops'), size: $('#size'),
  results: $('#results tbody'), resultsNote: $('#results-note'), theme: $('#theme'),
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const state = {
  rows: 0, cols: 0, cells: [], start: 0, goal: 0,
  marks: new Uint8Array(0), // per cell: 0 nothing, 1 explored, 2 route
  shown: null,              // the search result currently drawn on the map
  cursor: 0,                // the cell that has keyboard focus
  tool: 'wall',
};
let cellEls = [];
let animation = null;
let stroke = null;
const tableRows = new Map();

// ---------- building and drawing the grid ----------

function setupGrid(rows, cols, cells, start, goal) {
  stopAnimation();
  Object.assign(state, { rows, cols, cells, start, goal, marks: new Uint8Array(rows * cols), shown: null, cursor: start });
  ui.grid.style.setProperty('--cols', cols);
  ui.grid.setAttribute('aria-rowcount', rows);
  ui.grid.setAttribute('aria-colcount', cols);
  const rowEls = [];
  cellEls = [];
  for (let r = 0; r < rows; r++) {
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    row.className = 'grid-row';
    for (let c = 0; c < cols; c++) {
      const cell = document.createElement('div');
      cell.setAttribute('role', 'gridcell');
      cell.dataset.i = String(r * cols + c);
      cell.tabIndex = -1;
      row.append(cell);
      cellEls.push(cell);
    }
    rowEls.push(row);
  }
  ui.grid.replaceChildren(...rowEls);
  cellEls[start].tabIndex = 0;
  renderAll();
  clearTable();
  updateCellSize();
}

function renderCell(i) {
  const el = cellEls[i], cost = state.cells[i], mark = state.marks[i];
  let cls = 'cell';
  if (cost === 0) cls += ' wall';
  else if (cost > 1) cls += ' terrain';
  if (mark === 1) cls += ' visited';
  else if (mark === 2) cls += ' path';
  if (i === state.start) cls += ' start';
  else if (i === state.goal) cls += ' goal';
  if (el.className !== cls) el.className = cls;
  if (cost > 1) {
    el.style.setProperty('--w', ((cost - 2) / 7).toFixed(3));
    el.dataset.cost = String(cost);
  } else if (el.dataset.cost) {
    delete el.dataset.cost;
  }
  if (i === state.cursor) el.setAttribute('aria-label', describe(i));
}

function renderAll() {
  for (let i = 0; i < cellEls.length; i++) renderCell(i);
}

function describe(i) {
  const [r, c] = toRowCol(i, state.cols), cost = state.cells[i];
  const what = i === state.start ? 'start' : i === state.goal ? 'goal' : cost === 0 ? 'wall'
    : cost > 1 ? `terrain, cost ${cost}` : 'open';
  const mark = state.marks[i] === 2 ? ', on the route' : state.marks[i] === 1 ? ', explored' : '';
  return `Row ${r + 1}, column ${c + 1}: ${what}${mark}`;
}

// Cost digits are only drawn when cells are big enough to read them.
function updateCellSize() {
  const first = cellEls[0];
  if (first) ui.grid.classList.toggle('show-costs', first.getBoundingClientRect().width >= 17);
}
new ResizeObserver(updateCellSize).observe(ui.grid);

// ---------- editing ----------

function setCost(i, cost) {
  if (i === state.start || i === state.goal || state.cells[i] === cost) return false;
  state.cells[i] = cost;
  renderCell(i);
  return true;
}

// What a click does to a cell: the wall and terrain tools toggle.
function toggleValue(i) {
  const cost = state.cells[i], terrain = Number(ui.terrainCost.value);
  if (state.tool === 'wall') return cost === 0 ? 1 : 0;
  if (state.tool === 'terrain') return cost === terrain ? 1 : terrain;
  return 1;
}

// What painting-while-moving with the keyboard does: always apply the tool.
function paintValue() {
  return state.tool === 'wall' ? 0 : state.tool === 'terrain' ? Number(ui.terrainCost.value) : 1;
}

function moveMarker(which, i, { clearWall = false } = {}) {
  const other = which === 'start' ? state.goal : state.start;
  if (i === other || i === state[which]) return false;
  if (state.cells[i] === 0) {
    if (!clearWall) return false;
    state.cells[i] = 1;
  }
  const old = state[which];
  state[which] = i;
  renderCell(old);
  renderCell(i);
  return true;
}

// Edits come in bursts while dragging, so react at most once per frame.
let changeQueued = false;
function gridChanged() {
  if (changeQueued) return;
  changeQueued = true;
  requestAnimationFrame(() => {
    changeQueued = false;
    stopAnimation();
    clearTable('The map changed. Run or compare again to refresh the table.');
    // After a search, edits re-run it instantly so the route follows the drawing.
    if (state.shown) showResult(runSearch(state.shown.algorithm, 1), { animate: false });
  });
}

function cellAt(x, y) {
  const el = document.elementFromPoint(x, y)?.closest?.('.cell');
  return el && ui.grid.contains(el) ? Number(el.dataset.i) : -1;
}

ui.grid.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const i = cellAt(event.clientX, event.clientY);
  if (i < 0) return;
  event.preventDefault();
  ui.grid.setPointerCapture(event.pointerId);
  setCursor(i, true);
  if (i === state.start || i === state.goal) {
    stroke = { id: event.pointerId, kind: i === state.start ? 'start' : 'goal', last: i };
  } else {
    stroke = { id: event.pointerId, kind: 'paint', value: toggleValue(i), last: i };
    if (setCost(i, stroke.value)) gridChanged();
  }
  ui.grid.classList.add(stroke.kind === 'paint' ? 'is-painting' : 'is-dragging');
});

ui.grid.addEventListener('pointermove', event => {
  if (!stroke || event.pointerId !== stroke.id) return;
  const i = cellAt(event.clientX, event.clientY);
  if (i < 0 || i === stroke.last) return;
  let changed = false;
  if (stroke.kind === 'paint') {
    // Fill in every cell between the last two pointer positions, so fast strokes leave no gaps.
    for (const j of lineCells(stroke.last, i, state.cols)) changed = setCost(j, stroke.value) || changed;
  } else {
    changed = moveMarker(stroke.kind, i);
  }
  stroke.last = i;
  if (changed) gridChanged();
});

function endStroke(event) {
  if (!stroke || event.pointerId !== stroke.id) return;
  stroke = null;
  ui.grid.classList.remove('is-painting', 'is-dragging');
}
ui.grid.addEventListener('pointerup', endStroke);
ui.grid.addEventListener('pointercancel', endStroke);
ui.grid.addEventListener('lostpointercapture', endStroke);

// ---------- keyboard: one tab stop for the whole map, arrows move inside it ----------

function setCursor(i, focus) {
  const old = state.cursor;
  state.cursor = i;
  if (old !== i && cellEls[old]) {
    cellEls[old].tabIndex = -1;
    cellEls[old].removeAttribute('aria-label');
  }
  cellEls[i].tabIndex = 0;
  renderCell(i);
  if (focus) cellEls[i].focus();
}

ui.grid.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const [r, c] = toRowCol(state.cursor, state.cols);
  const moves = {
    ArrowUp: [r - 1, c], ArrowDown: [r + 1, c], ArrowLeft: [r, c - 1], ArrowRight: [r, c + 1],
    Home: [r, 0], End: [r, state.cols - 1],
  };
  if (event.key in moves) {
    event.preventDefault();
    const [nr, nc] = moves[event.key];
    if (nr < 0 || nc < 0 || nr >= state.rows || nc >= state.cols) return;
    const next = toIndex(nr, nc, state.cols);
    if (event.shiftKey && setCost(next, paintValue())) gridChanged();
    setCursor(next, true);
    return;
  }
  const key = event.key.toLowerCase();
  if (key === ' ' || key === 'enter') {
    if (setCost(state.cursor, toggleValue(state.cursor))) gridChanged();
  } else if (key === 'delete' || key === 'backspace') {
    if (setCost(state.cursor, 1)) gridChanged();
  } else if (key === 's' || key === 'g') {
    if (moveMarker(key === 's' ? 'start' : 'goal', state.cursor, { clearWall: true })) gridChanged();
  } else {
    return;
  }
  event.preventDefault();
  renderCell(state.cursor);
});

// ---------- running and animating ----------

function searchGrid() {
  const cells = ui.weighted.checked ? state.cells : state.cells.map(cost => (cost ? 1 : 0));
  return { rows: state.rows, cols: state.cols, cells, start: state.start, goal: state.goal };
}

function runSearch(id, repeats = 5) {
  return compareAlgorithms(searchGrid(), [id], { repeats })[0];
}

function clearMarks() {
  for (let i = 0; i < state.marks.length; i++) {
    if (state.marks[i]) { state.marks[i] = 0; renderCell(i); }
  }
}

function mark(i, value) {
  state.marks[i] = value;
  renderCell(i);
}

function showResult(result, { animate }) {
  stopAnimation();
  clearMarks();
  state.shown = result;
  if (!animate) {
    for (const i of result.visited) state.marks[i] = 1;
    for (const i of result.path) state.marks[i] = 2;
    renderAll();
    announce(result);
    return;
  }
  animation = { result, visited: 0, path: 0, budget: 0, last: null, frame: 0 };
  ui.grid.classList.add('animating');
  ui.skip.disabled = false;
  ui.status.textContent = `${NAMES[result.algorithm]}: exploring…`;
  animation.frame = requestAnimationFrame(step);
}

// Explored cells appear in the order the search expanded them, then the route draws.
function step(now) {
  const a = animation;
  if (!a) return;
  const rate = SPEEDS[Number(ui.speed.value) - 1];
  const { visited, path } = a.result;
  const seconds = a.last === null ? 0 : Math.min(100, now - a.last) / 1000; // capped, so a background tab doesn't jump ahead
  a.last = now;
  if (a.visited < visited.length) {
    a.budget += seconds * rate;
    while (a.budget >= 1 && a.visited < visited.length) { mark(visited[a.visited++], 1); a.budget--; }
    ui.progress.textContent = `${a.visited} / ${visited.length} explored`;
  } else if (a.path < path.length) {
    a.budget += seconds * Math.max(30, rate / 2);
    while (a.budget >= 1 && a.path < path.length) { mark(path[a.path++], 2); a.budget--; }
  } else {
    finishAnimation();
    return;
  }
  a.frame = requestAnimationFrame(step);
}

function finishAnimation() {
  const a = animation;
  if (!a) return;
  cancelAnimationFrame(a.frame);
  animation = null;
  ui.grid.classList.remove('animating');
  for (let i = a.visited; i < a.result.visited.length; i++) mark(a.result.visited[i], 1);
  for (let i = a.path; i < a.result.path.length; i++) mark(a.result.path[i], 2);
  ui.skip.disabled = true;
  ui.progress.textContent = '';
  announce(a.result);
}

function stopAnimation() {
  finishAnimation();
}

function announce(result) {
  const name = NAMES[result.algorithm];
  const weights = ui.weighted.checked ? '' : ' (weights off)';
  ui.status.textContent = result.found
    ? `${name}: ${result.steps} moves, cost ${result.cost}${weights}, ${result.visited.length} cells explored.`
    : `${name}: no route. Explored all ${result.visited.length} reachable cells.`;
}

// ---------- comparison table ----------

function clearTable(note = EMPTY_TABLE) {
  tableRows.clear();
  ui.results.replaceChildren();
  ui.resultsNote.textContent = note;
}

function recordResults(results) {
  for (const result of results) tableRows.set(result.algorithm, result);
  const rows = ALGORITHMS.filter(a => tableRows.has(a.id)).map(a => tableRows.get(a.id));
  // Badges only mean something when the rows differ.
  const costs = rows.filter(r => r.found).map(r => r.cost), counts = rows.map(r => r.visited.length);
  const bestCost = new Set(costs).size > 1 ? Math.min(...costs) : null;
  const fewestVisited = new Set(counts).size > 1 ? Math.min(...counts) : null;
  ui.results.replaceChildren(...rows.map(result => {
    const tr = document.createElement('tr');
    if (result === state.shown || result.algorithm === ui.algorithm.value) tr.className = 'current';
    const name = document.createElement('th');
    name.scope = 'row';
    const show = document.createElement('button');
    show.type = 'button';
    show.className = 'link-button';
    show.textContent = NAMES[result.algorithm];
    show.title = `Show ${NAMES[result.algorithm]} on the map`;
    show.addEventListener('click', () => {
      ui.algorithm.value = result.algorithm;
      updateAlgorithmNote();
      showResult(result, { animate: ui.animate.checked });
      recordResults([]);
    });
    name.append(show);
    tr.append(name,
      tableCell(result.found ? result.steps : 'no route'),
      tableCell(result.found ? result.cost : '–', result.found && result.cost === bestCost ? 'lowest' : ''),
      tableCell(result.visited.length, result.visited.length === fewestVisited ? 'fewest' : ''),
      tableCell(result.maxFrontier),
      tableCell(result.ms < 0.01 ? '<0.01' : result.ms.toFixed(2)));
    return tr;
  }));
  ui.resultsNote.textContent = `${state.rows} × ${state.cols} grid${ui.weighted.checked ? '' : ', terrain weights off'}.`;
}

function tableCell(text, badge = '') {
  const td = document.createElement('td');
  td.textContent = String(text);
  if (badge) {
    const tag = document.createElement('span');
    tag.className = 'badge';
    tag.textContent = badge;
    td.append(' ', tag);
  }
  return td;
}

// ---------- maps ----------

function currentSize() {
  return SIZES[ui.size.value] ?? SIZES.medium;
}

function loadExample() {
  const [rows, cols] = currentSize();
  const { cells, start, goal } = exampleMap(rows, cols);
  setupGrid(rows, cols, cells, start, goal);
  ui.status.textContent = 'Example loaded. Try A*, then Dijkstra and BFS, or press Compare all.';
}

function randomMaze() {
  const [rows, cols] = currentSize();
  const seed = Math.floor(Math.random() * 1e9);
  const rng = createRng(seed);
  let { cells, start, goal } = generateMaze(rows, cols, { algorithm: ui.mazeAlgorithm.value, rng });
  if (ui.mazeLoops.checked) cells = addLoops(cells, rows, cols, { rng, fraction: 0.15 });
  setupGrid(rows, cols, cells, start, goal);
  const name = ui.mazeAlgorithm.selectedOptions[0].textContent;
  ui.status.textContent = `${name} maze${ui.mazeLoops.checked ? ' with loops' : ''} (seed ${seed}).`;
}

function scatter() {
  const rng = createRng(Math.floor(Math.random() * 1e9));
  const next = scatterTerrain(state.cells, state.rows, state.cols, { rng, density: 0.25 });
  next[state.start] = state.cells[state.start];
  next[state.goal] = state.cells[state.goal];
  state.cells = next;
  renderAll();
  gridChanged();
  ui.status.textContent = 'Scattered terrain over open cells.';
}

function replaceCells(predicate, value, message) {
  let changed = false;
  state.cells.forEach((cost, i) => { if (predicate(cost)) changed = setCost(i, value) || changed; });
  if (changed) gridChanged();
  ui.status.textContent = message;
}

// ---------- controls ----------

function updateAlgorithmNote() {
  ui.algorithmNote.textContent = NOTES[ui.algorithm.value];
}

function updateOutputs() {
  ui.speedOut.textContent = `${SPEEDS[Number(ui.speed.value) - 1].toLocaleString()} cells/s`;
  ui.terrainCostOut.textContent = ui.terrainCost.value;
}

$('#run').addEventListener('click', () => {
  const result = runSearch(ui.algorithm.value);
  showResult(result, { animate: ui.animate.checked });
  recordResults([result]);
});

$('#compare').addEventListener('click', () => {
  const results = compareAlgorithms(searchGrid());
  showResult(results.find(r => r.algorithm === ui.algorithm.value), { animate: false });
  recordResults(results);
});

ui.skip.addEventListener('click', finishAnimation);
ui.algorithm.addEventListener('change', updateAlgorithmNote);
ui.speed.addEventListener('input', updateOutputs);
ui.terrainCost.addEventListener('input', updateOutputs);
ui.weighted.addEventListener('change', () => {
  ui.grid.classList.toggle('unweighted', !ui.weighted.checked);
  gridChanged();
});

document.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => {
  state.tool = button.dataset.tool;
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
}));

$('#maze').addEventListener('click', randomMaze);
$('#scatter').addEventListener('click', scatter);
$('#example').addEventListener('click', loadExample);
ui.size.addEventListener('change', loadExample);
$('#clear-search').addEventListener('click', () => {
  stopAnimation();
  clearMarks();
  state.shown = null;
  clearTable();
  ui.status.textContent = 'Search cleared.';
});
$('#clear-walls').addEventListener('click', () => replaceCells(cost => cost === 0, 1, 'Walls cleared.'));
$('#clear-terrain').addEventListener('click', () => replaceCells(cost => cost > 1, 1, 'Terrain cleared.'));
$('#reset').addEventListener('click', () => {
  const [rows, cols] = currentSize();
  const { start, goal } = exampleMap(rows, cols);
  setupGrid(rows, cols, Array(rows * cols).fill(1), start, goal);
  ui.status.textContent = 'Blank map. Drag on it to draw walls.';
});

// ---------- theme: follows the system until you pick one ----------

function currentTheme() {
  return document.documentElement.dataset.theme
    || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
function updateThemeButton() {
  ui.theme.setAttribute('aria-label', `Switch to ${currentTheme() === 'dark' ? 'light' : 'dark'} theme`);
}
ui.theme.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('pathfinder-theme', next); } catch { /* storage may be blocked */ }
  updateThemeButton();
});

// ---------- start ----------

if (reducedMotion.matches) ui.animate.checked = false;
reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) ui.animate.checked = false; });
if (matchMedia('(max-width: 640px)').matches) ui.size.value = 'small';
ui.grid.classList.toggle('unweighted', !ui.weighted.checked); // browsers may restore form state on reload
updateAlgorithmNote();
updateOutputs();
updateThemeButton();
loadExample();
