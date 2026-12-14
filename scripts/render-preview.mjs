// Draws docs/algorithms.svg: the four searches on the page's example map,
// using the real search module. Run with `npm run preview` after changing
// the algorithms so the README picture stays honest.
import { writeFileSync } from 'node:fs';
import { exampleMap } from '../src/maze.js';
import { ALGORITHMS, search } from '../src/search.js';

const rows = 21, cols = 41, size = 8, gap = 1, pad = 16, titleH = 40;
const grid = { rows, cols, ...exampleMap(rows, cols) };
const panelW = cols * (size + gap) + gap, panelH = rows * (size + gap) + gap;
const legendH = 22;
const width = pad * 3 + panelW * 2, height = pad * 3 + (panelH + titleH) * 2 + legendH;
const color = { open: '#ffffff', wall: '#2b3245', terrain: '#b98c55', visited: '#b4c3ff', visitedTerrain: '#8f86a8', path: '#fbbf24', start: '#059669', goal: '#e11d48' };

const panels = ALGORITHMS.map((algorithm, n) => {
  const result = search(grid, algorithm.id);
  const visited = new Set(result.visited), path = new Set(result.path);
  const x0 = pad + (n % 2) * (panelW + pad), y0 = pad + Math.floor(n / 2) * (panelH + titleH + pad);
  const rects = [];
  for (let i = 0; i < grid.cells.length; i++) {
    const cost = grid.cells[i];
    let fill = cost === 0 ? color.wall : cost > 1 ? color.terrain : color.open;
    if (visited.has(i)) fill = cost > 1 ? color.visitedTerrain : color.visited;
    if (path.has(i)) fill = color.path;
    if (i === grid.start) fill = color.start;
    if (i === grid.goal) fill = color.goal;
    if (fill === color.open) continue; // the pattern already draws empty cells
    const x = x0 + gap + (i % cols) * (size + gap), y = y0 + titleH + gap + Math.floor(i / cols) * (size + gap);
    rects.push(`<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${fill}"/>`);
  }
  const stats = `${result.steps} moves · cost ${result.cost} · ${result.visited.length} cells explored`;
  return [
    `<text x="${x0}" y="${y0 + 16}" class="title">${algorithm.short}</text>`,
    `<text x="${x0}" y="${y0 + 32}" class="stats">${stats}</text>`,
    // A tiled pattern draws the empty cells and grid lines in one element.
    `<pattern id="cells-${n}" width="${size + gap}" height="${size + gap}" patternUnits="userSpaceOnUse" x="${x0}" y="${y0 + titleH}">`
      + `<rect width="${size + gap}" height="${size + gap}" fill="#e2e6f0"/><rect x="${gap}" y="${gap}" width="${size}" height="${size}" fill="${color.open}"/></pattern>`,
    `<rect x="${x0}" y="${y0 + titleH}" width="${panelW}" height="${panelH}" fill="url(#cells-${n})"/>`,
    ...rects,
  ].join('\n');
});

const legendItems = [['Start', color.start], ['Goal', color.goal], ['Wall', color.wall], ['Terrain (cost 5)', color.terrain],
  ['Explored', color.visited], ['Explored terrain', color.visitedTerrain], ['Route', color.path]];
let lx = pad;
const legend = legendItems.map(([label, fill]) => {
  const y = height - pad - 10, out = `<rect x="${lx}" y="${y}" width="10" height="10" rx="2" fill="${fill}"/><text x="${lx + 15}" y="${y + 9}" class="stats">${label}</text>`;
  lx += 30 + label.length * 6.5;
  return out;
}).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="t">
<title id="t">BFS, Dijkstra, A* and Greedy best-first search on the same ${rows} by ${cols} map</title>
<style>text{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;fill:#151a2b}.title{font-size:15px;font-weight:700}.stats{font-size:12px;fill:#5a6277}</style>
<rect width="100%" height="100%" fill="#f4f6fb"/>
${panels.join('\n')}
${legend}
</svg>
`;
writeFileSync(new URL('../docs/algorithms.svg', import.meta.url), svg);
console.log(`wrote docs/algorithms.svg (${svg.length} bytes)`);
