import test from 'node:test';
import assert from 'node:assert/strict';
import { knightLayers, zeroOneDeque, kruskalWalk, WALL_GRID, BRIDGES } from './graphsFour.js';

// The table printed by the lecture's program for an 8 by 8 board with the knight in the corner.
const TABLE = [
  ' 0  3  2  3  2  3  4  5',
  ' 3  4  1  2  3  4  3  4',
  ' 2  1  4  3  2  3  4  5',
  ' 3  2  3  2  3  4  3  4',
  ' 2  3  2  3  4  3  4  5',
  ' 3  4  3  4  3  4  5  4',
  ' 4  3  4  3  4  5  4  5',
  ' 5  4  5  4  5  4  5  6'
].map((line) => line.trim().split(/\s+/).map(Number));

test('the knight layers end on the table the lecture prints, with 512 looks', () => {
  const frames = knightLayers(8);
  const last = frames.at(-1);
  assert.deepEqual(last.dist, TABLE);
  assert.equal(last.looks, 512);
  assert.equal(last.done, true);
  assert.equal(last.dist[7][7], 6);
  // layers 0 to 6 plus the frame that serves the last layer
  assert.equal(frames.length, 8);
  assert.equal(frames[0].reached, 1);
  assert.equal(last.reached, 64);
  // a frame discovers exactly the squares of its distance
  for (const f of frames.slice(0, -1)) for (const [r, c] of f.fresh) assert.equal(f.dist[r][c], f.d);
});

test('on a 3 by 3 board the middle is never reached and the far corner is 4 jumps away', () => {
  const frames = knightLayers(3);
  const last = frames.at(-1);
  assert.equal(last.dist[1][1], -1);
  assert.equal(last.dist[2][2], 4);
  assert.equal(last.reached, 8);
  assert.equal(last.looks, 64);
  assert.match(last.note, /1 square can never be reached/);
  assert.equal(frames.length, 6);
});

test('0-1 BFS on the lecture grid: 20 pops, 11 to the front, 8 to the back, 1 wall', () => {
  const frames = zeroOneDeque();
  const last = frames.at(-1);
  assert.equal(last.pops, 20);
  assert.equal(last.front, 11);
  assert.equal(last.back, 8);
  assert.equal(last.dist[3][4], 1);
  assert.equal(frames.length, 21);
  assert.deepEqual(last.deque, []);
  assert.equal(WALL_GRID.length, 4);
  // the distances waiting in the deque never differ by more than 1, and never decrease from front to back
  for (const f of frames) {
    const ds = f.deque.map((e) => e.d);
    assert.deepEqual(ds, ds.slice().sort((a, b) => a - b));
    if (ds.length) assert.ok(ds.at(-1) - ds[0] <= 1);
  }
  // the route back from the end has 9 steps (10 cells): longer than the 7-step way, with fewer walls
  let cell = [3, 4];
  let cells = 1;
  while (last.parent[cell[0]][cell[1]]) { cell = last.parent[cell[0]][cell[1]]; cells++; }
  assert.equal(cells, 10);
});

test('Kruskal builds 1-3, 2-3, 3-4 and 4-5 for 11, and skips the three that would close a loop', () => {
  const frames = kruskalWalk();
  const last = frames.at(-1);
  assert.equal(frames.length, 8);
  assert.equal(last.cost, 11);
  assert.equal(last.built, 4);
  const built = BRIDGES.filter((b, i) => last.status[i] === 'built').map((b) => `${b[0]}-${b[1]}`);
  assert.deepEqual(built.sort(), ['1-3', '2-3', '3-4', '4-5']);
  const skipped = BRIDGES.filter((b, i) => last.status[i] === 'skipped').map((b) => `${b[0]}-${b[1]}`);
  assert.deepEqual(skipped.sort(), ['1-2', '2-4', '3-5']);
  assert.equal(new Set(last.group).size, 1);
  // after the first three frames the order of the lecture is 1-3, 2-3, 3-4
  assert.equal(frames[1].current, 1);
  assert.equal(frames[4].current, 0);
});

test('the dearest bridge first still joins everything, but it is not the cheapest', () => {
  const last = kruskalWalk(true).at(-1);
  assert.equal(last.built, 4);
  // 3-5 for 8, 2-4 for 7, 4-5 for 5 and 1-2 for 4
  assert.equal(last.cost, 8 + 7 + 5 + 4);
});
