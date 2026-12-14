import test from 'node:test';
import assert from 'node:assert/strict';
import { lineCells, manhattan, pathCost, toIndex, toRowCol } from '../src/grid.js';
import { createRng, randomInt, shuffle } from '../src/rng.js';

test('row/col conversion round-trips', () => {
  for (let i = 0; i < 35; i++) assert.equal(toIndex(...toRowCol(i, 7), 7), i);
  assert.deepEqual(toRowCol(15, 7), [2, 1]);
});

test('manhattan distance', () => {
  assert.equal(manhattan(0, 0, 5), 0);
  assert.equal(manhattan(0, 24, 5), 8);
  assert.equal(manhattan(4, 20, 5), 8);
  assert.equal(manhattan(7, 12, 5), 1);
});

test('lineCells includes both ends and steps one cell at a time without gaps', () => {
  const cols = 30, rng = createRng(1);
  for (let n = 0; n < 300; n++) {
    const a = randomInt(rng, 600), b = randomInt(rng, 600);
    const line = lineCells(a, b, cols);
    assert.equal(line[0], a); assert.equal(line.at(-1), b);
    for (let i = 1; i < line.length; i++) {
      const [r0, c0] = toRowCol(line[i - 1], cols), [r1, c1] = toRowCol(line[i], cols);
      assert.ok(Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0)) === 1);
    }
    const [ra, ca] = toRowCol(a, cols), [rb, cb] = toRowCol(b, cols);
    assert.equal(line.length, Math.max(Math.abs(ra - rb), Math.abs(ca - cb)) + 1);
  }
  assert.deepEqual(lineCells(4, 4, 10), [4]);
  assert.deepEqual(lineCells(0, 3, 10), [0, 1, 2, 3]);
});

test('pathCost ignores the start cell', () => {
  assert.equal(pathCost([0, 1, 2], [9, 2, 3]), 5);
  assert.equal(pathCost([0], [9]), 0);
});

test('seeded rng is reproducible and stays in [0, 1)', () => {
  const a = createRng(123), b = createRng(123), c = createRng(124);
  const seqA = Array.from({ length: 1000 }, a), seqB = Array.from({ length: 1000 }, b);
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA.slice(0, 10), Array.from({ length: 10 }, c));
  assert.ok(seqA.every(x => x >= 0 && x < 1));
  const mean = seqA.reduce((s, x) => s + x, 0) / seqA.length;
  assert.ok(Math.abs(mean - 0.5) < 0.05);
});

test('shuffle is a permutation', () => {
  const list = Array.from({ length: 50 }, (_, i) => i);
  const shuffled = shuffle(createRng(3), [...list]);
  assert.notDeepEqual(shuffled, list);
  assert.deepEqual([...shuffled].sort((x, y) => x - y), list);
});
