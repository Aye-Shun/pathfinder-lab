// A binary min-heap keyed by a number, with two tie-breakers:
// an optional secondary key, then insertion order (so equal keys come out FIFO).
// Stable ordering keeps every search deterministic, which the tests rely on.
//
// push and pop are O(log n); peek and size are O(1).
// Entries are never updated in place: the searches push a cell again when they
// find a cheaper route and skip stale copies when they pop (lazy deletion).

export class MinHeap {
  #items = [];
  #keys = [];
  #ties = [];
  #order = [];
  #counter = 0;

  get size() { return this.#items.length; }
  isEmpty() { return this.#items.length === 0; }

  peek() { return this.#items[0]; }
  peekKey() { return this.#keys[0]; }

  push(item, key, tie = 0) {
    if (typeof key !== 'number' || Number.isNaN(key)) throw new TypeError('Heap keys must be numbers.');
    this.#items.push(item);
    this.#keys.push(key);
    this.#ties.push(tie);
    this.#order.push(this.#counter++);
    this.#siftUp(this.#items.length - 1);
  }

  pop() {
    const n = this.#items.length;
    if (n === 0) return undefined;
    const top = this.#items[0];
    this.#swap(0, n - 1);
    this.#items.pop(); this.#keys.pop(); this.#ties.pop(); this.#order.pop();
    if (n > 1) this.#siftDown(0);
    return top;
  }

  // Exposed for tests: true when every parent sorts before both children.
  isValid() {
    for (let i = 1; i < this.#items.length; i++) {
      if (this.#less(i, (i - 1) >> 1)) return false;
    }
    return true;
  }

  #less(a, b) {
    if (this.#keys[a] !== this.#keys[b]) return this.#keys[a] < this.#keys[b];
    if (this.#ties[a] !== this.#ties[b]) return this.#ties[a] < this.#ties[b];
    return this.#order[a] < this.#order[b];
  }

  #swap(a, b) {
    const items = this.#items, keys = this.#keys, ties = this.#ties, order = this.#order;
    let t = items[a]; items[a] = items[b]; items[b] = t;
    t = keys[a]; keys[a] = keys[b]; keys[b] = t;
    t = ties[a]; ties[a] = ties[b]; ties[b] = t;
    t = order[a]; order[a] = order[b]; order[b] = t;
  }

  #siftUp(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.#less(i, parent)) break;
      this.#swap(i, parent);
      i = parent;
    }
  }

  #siftDown(i) {
    const n = this.#items.length;
    for (;;) {
      const left = 2 * i + 1, right = left + 1;
      let smallest = i;
      if (left < n && this.#less(left, smallest)) smallest = left;
      if (right < n && this.#less(right, smallest)) smallest = right;
      if (smallest === i) return;
      this.#swap(i, smallest);
      i = smallest;
    }
  }
}
