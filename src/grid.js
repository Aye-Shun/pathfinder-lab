// Grid helpers shared by the searches, the maze generator and the page.
// A grid is { rows, cols, cells, start, goal }. cells is a flat row-major array:
// 0 is a wall, 1 to 9 is the cost of stepping into that cell.

export const MAX_CELLS = 10_000;
export const MIN_COST = 1;
export const MAX_COST = 9;

export function validateGrid({ rows, cols, cells, start, goal }) {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 || rows * cols > MAX_CELLS) {
    throw new Error('Grid dimensions must be positive integers with at most 10,000 cells.');
  }
  if (!Array.isArray(cells) || cells.length !== rows * cols ||
      Array.from(cells).some(cost => !Number.isInteger(cost) || cost < 0 || cost > MAX_COST)) {
    throw new Error('Each cell must have an integer cost from 0 (wall) to 9.');
  }
  for (const index of [start, goal]) {
    if (!Number.isInteger(index) || index < 0 || index >= cells.length || cells[index] === 0) {
      throw new Error('Start and goal must be walkable grid positions.');
    }
  }
}

// Up, right, down, left. The fixed order keeps results deterministic.
export function neighbors(index, rows, cols) {
  const row = Math.floor(index / cols), col = index % cols;
  return [row > 0 ? index - cols : -1, col < cols - 1 ? index + 1 : -1,
    row < rows - 1 ? index + cols : -1, col > 0 ? index - 1 : -1].filter(value => value >= 0);
}

export function toRowCol(index, cols) {
  return [Math.floor(index / cols), index % cols];
}

export function toIndex(row, col, cols) {
  return row * cols + col;
}

// Manhattan distance. With 4-way moves and a minimum step cost of 1 it never
// overestimates the remaining cost, so A* using it stays optimal.
export function manhattan(a, b, cols) {
  return Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols));
}

// Cells on a straight line between two cells (Bresenham), both ends included.
// The page uses it so a fast mouse or finger drag paints without gaps.
export function lineCells(from, to, cols) {
  let [r0, c0] = toRowCol(from, cols);
  const [r1, c1] = toRowCol(to, cols);
  const dr = Math.abs(r1 - r0), dc = Math.abs(c1 - c0);
  const sr = r0 < r1 ? 1 : -1, sc = c0 < c1 ? 1 : -1;
  let error = dc - dr;
  const out = [];
  for (;;) {
    out.push(toIndex(r0, c0, cols));
    if (r0 === r1 && c0 === c1) return out;
    const twice = 2 * error;
    if (twice > -dr) { error -= dr; c0 += sc; }
    if (twice < dc) { error += dc; r0 += sr; }
  }
}

export function pathCost(path, cells) {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += cells[path[i]];
  return total;
}
