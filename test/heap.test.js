import test from 'node:test';
import assert from 'node:assert/strict';
import { MinHeap } from '../src/heap.js';
import { createRng } from '../src/rng.js';

test('empty heap', () => {
  const heap = new MinHeap();
  assert.equal(heap.size, 0);
  assert.equal(heap.isEmpty(), true);
  assert.equal(heap.peek(), undefined);
  assert.equal(heap.pop(), undefined);
  assert.equal(heap.isValid(), true);
});

test('pops in ascending key order and keeps the heap property after every operation', () => {
  const rng = createRng(42);
  for (let round = 0; round < 50; round++) {
    const heap = new MinHeap();
    const keys = Array.from({ length: 1 + Math.floor(rng() * 200) }, () => Math.floor(rng() * 50));
    keys.forEach((key, i) => { heap.push(i, key); assert.ok(heap.isValid()); });
    assert.equal(heap.size, keys.length);
    const out = [];
    while (!heap.isEmpty()) {
      assert.equal(heap.peekKey(), Math.min(...remainingKeys(keys, out)));
      out.push(heap.pop());
      assert.ok(heap.isValid());
    }
    const popped = out.map(i => keys[i]);
    assert.deepEqual(popped, [...keys].sort((a, b) => a - b));
  }
});

// keys of items not yet popped
function remainingKeys(keys, popped) {
  const gone = new Set(popped);
  return keys.filter((_, i) => !gone.has(i));
}

test('equal keys come out in insertion order (stable)', () => {
  const heap = new MinHeap();
  for (const label of ['a', 'b', 'c', 'd']) heap.push(label, 7);
  heap.push('first', 1);
  assert.deepEqual([heap.pop(), heap.pop(), heap.pop(), heap.pop(), heap.pop()], ['first', 'a', 'b', 'c', 'd']);
});

test('the secondary key breaks ties before insertion order', () => {
  const heap = new MinHeap();
  heap.push('far', 10, 5);
  heap.push('near', 10, 1);
  heap.push('cheap', 9, 99);
  assert.deepEqual([heap.pop(), heap.pop(), heap.pop()], ['cheap', 'near', 'far']);
});

test('interleaved pushes and pops match a sorted-array model', () => {
  const rng = createRng(7);
  const heap = new MinHeap(), model = [];
  for (let step = 0; step < 5000; step++) {
    if (model.length && rng() < 0.45) {
      model.sort((a, b) => a.key - b.key || a.seq - b.seq);
      assert.equal(heap.pop(), model.shift().seq);
    } else {
      const key = rng() * 100;
      heap.push(step, key);
      model.push({ key, seq: step });
    }
    assert.equal(heap.size, model.length);
  }
  assert.ok(heap.isValid());
});

test('accepts negative and fractional keys, rejects non-numbers', () => {
  const heap = new MinHeap();
  heap.push('b', 0.5); heap.push('a', -3); heap.push('c', Infinity);
  assert.deepEqual([heap.pop(), heap.pop(), heap.pop()], ['a', 'b', 'c']);
  assert.throws(() => heap.push('x', NaN), TypeError);
  assert.throws(() => heap.push('x', '3'), TypeError);
});
