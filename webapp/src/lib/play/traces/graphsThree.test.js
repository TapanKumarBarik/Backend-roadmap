import test from 'node:test';
import assert from 'node:assert/strict';
import { topoSteps, dijkstraSteps, unionSteps, JOB_COUNT } from './graphsThree.js';

test('Kahn with a queue places 2 3 6 5 4 1, with a heap 2 3 5 1 6 4, and reads each road once', () => {
  const queue = topoSteps('queue');
  const heap = topoSteps('heap');
  assert.deepEqual(queue.at(-1).placed, [2, 3, 6, 5, 4, 1]);
  assert.deepEqual(heap.at(-1).placed, [2, 3, 5, 1, 6, 4]);
  assert.equal(queue.at(-1).reads, 5);
  assert.equal(heap.at(-1).reads, 5);
  assert.deepEqual(queue[0].free, [2, 3, 6]);
  assert.deepEqual(queue[0].waiting.slice(1), [2, 0, 0, 2, 1, 0]);
  // the heap hands out the smallest free job: after placing 2 and 3 the free jobs are 5 and 6, and 5 goes first
  assert.deepEqual(heap[2].free, [5, 6]);
  assert.equal(heap[3].active, 5);
  // every step places one job and the counts never go below zero
  for (const steps of [queue, heap]) {
    assert.equal(steps.length, JOB_COUNT + 1);
    steps.forEach((step, i) => {
      assert.equal(step.placed.length, i);
      assert.ok(step.waiting.every((n) => n >= 0));
    });
  }
});

test('with the road 1 to 3 only jobs 2 and 6 are placed, and 1, 3, 4, 5 are stuck', () => {
  const steps = topoSteps('loop');
  const end = steps.at(-1);
  assert.deepEqual(end.placed, [2, 6]);
  assert.deepEqual(end.stuck, [1, 3, 4, 5]);
  assert.deepEqual(end.free, []);
  assert.match(end.note, /only 2 of 6 are placed/);
  assert.equal(end.reads, 2);
});

test('Dijkstra gives 0 3 1 4 7 and never reaches stop 6; BFS adding minutes gives 0 4 1 5 8', () => {
  const heap = dijkstraSteps('heap');
  assert.deepEqual(heap.at(-1).dist.slice(1), [0, 3, 1, 4, 7, null]);
  assert.deepEqual(heap.at(-1).done, [1, 3, 2, 4, 5]);
  // two old pairs come out of the heap and are skipped: (4, 2) and (6, 4)
  assert.deepEqual(heap.filter((s) => s.stale).map((s) => s.note.match(/\((\d+), (\d+)\)/).slice(1).join()), ['4,2', '6,4']);
  assert.equal(heap.length, 8);
  assert.deepEqual(heap.at(-1).list, []);
  const bfs = dijkstraSteps('bfs');
  assert.deepEqual(bfs.at(-1).dist.slice(1), [0, 4, 1, 5, 8, null]);
  assert.match(bfs.at(-1).note, /costs 3/);
});

test('union-find counts 8 7 6 5 4 3 2 1 groups as the seven roads arrive, and halving shortens the questions about stop 1', () => {
  const size = unionSteps(false);
  const halving = unionSteps(true);
  for (const frames of [size, halving]) {
    assert.deepEqual(frames.map((f) => f.groups), [8, 7, 6, 5, 4, 3, 2, 1, 1, 1, 1, 1]);
    assert.deepEqual(frames.at(-1).parent.slice(1), frames === size ? [2, 4, 4, 8, 6, 8, 8, 8] : [8, 4, 4, 8, 6, 8, 8, 8]);
  }
  // joining roots walks nothing; each question about stop 1 asks twice and walks 3 steps each time without halving: 4 x 6 = 24
  assert.equal(size[7].steps, 0);
  assert.equal(size.at(-1).steps, 24);
  assert.equal(halving.at(-1).steps, 9);
  assert.ok(halving.at(-1).steps < size.at(-1).steps);
});
