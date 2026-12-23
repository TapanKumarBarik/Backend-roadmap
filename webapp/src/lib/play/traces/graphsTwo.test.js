import test from 'node:test';
import assert from 'node:assert/strict';
import { crate, spread, cycleWalk, teamWalk } from './graphsTwo.js';

// The numbers below are the ones the lecture prints: the crate takes 2 minutes with both rotten oranges, the cycle search reads 8 entries on the four roads and stops
// after 5 on the five (the clash is (4, 3)), and the two-team search reads 10 entries on the square with a tail and stops after 5 with the road 2-4 (clash (2, 4)).

test('with both rotten oranges the crate is rotten after 2 minutes, in the layers the lecture shows', () => {
  const frames = spread(0);
  assert.deepEqual(frames.map((f) => f.kind), ['start', 'minute', 'minute', 'done']);
  assert.deepEqual(frames.at(-1).when, [[0, 1, 2, -1], [1, 2, -1, 1], [-1, 2, 1, 0]]);
  assert.equal(frames.at(-1).answer, 2);
  assert.equal(frames.at(-1).fresh, 0);
  assert.equal(frames[0].fresh, 7, 'seven fresh oranges to begin with');
  assert.deepEqual(frames[1].news.sort(), [[0, 1], [1, 0], [1, 3], [2, 2]].sort(), 'minute 1: the neighbours of both rotten oranges');
});

test('one rotten orange alone is slower, and one orange can be cut off for good', () => {
  const left = spread(1);
  assert.equal(left.at(-1).answer, -1, 'the orange behind the empty cells never rots');
  assert.equal(left.at(-1).fresh, 1);
  assert.equal(left.at(-1).minute, 4, 'the others finish after 4 minutes');
  assert.equal(left.at(-1).when[1][3], -1);
  const right = spread(2);
  assert.equal(right.at(-1).answer, 5);
  assert.equal(right.at(-1).minute, 5);
  assert.equal(right.at(-1).fresh, 0);
});

test('every minute rots only fresh oranges beside a rotten one, and the minutes never skip', () => {
  for (const variant of [0, 1, 2]) {
    const frames = spread(variant);
    frames.forEach((frame, i) => {
      assert.equal(frame.minute, Math.min(i, frames.at(-1).minute));
      for (const [r, c] of frame.news) assert.equal(frame.when[r][c], frame.minute);
    });
    const flat = frames.at(-1).when.flat();
    assert.equal(flat.filter((t) => t === 0).length, variant === 0 ? 2 : 1);
  }
  assert.deepEqual(crate.flat().filter((v) => v === 1).length, 7);
});

test('the cycle search stops at a marked stop that is not the parent, and a map without a cycle needs every entry', () => {
  const plain = cycleWalk(false);
  assert.equal(plain.answer, false);
  assert.equal(plain.reads, 8);
  assert.equal(plain.clash, null);
  assert.deepEqual(plain.frames.map((f) => f.kind).filter((k) => k === 'parent').length, 4, 'every road is read once back to the parent');
  assert.equal(plain.frames.at(-1).kind, 'done');
  assert.equal(plain.frames.filter((f) => f.kind === 'begin').map((f) => f.u).join(), '1,6', 'stop 6 is a group of its own');
  const loop = cycleWalk(true);
  assert.equal(loop.answer, true);
  assert.equal(loop.reads, 5);
  assert.deepEqual(loop.clash, [4, 3]);
  assert.equal(loop.frames.at(-1).kind, 'clash');
  assert.equal(loop.frames.at(-1).parent[4], 2, 'stop 4 was reached from 2, so 3 is another way in');
});

test('the two-team search colours the square 1, 2, 1, 2 and the tail 1, and the road 2-4 puts two stops of one team side by side', () => {
  const plain = teamWalk(false);
  assert.equal(plain.answer, true);
  assert.equal(plain.reads, 10);
  assert.deepEqual(plain.frames.at(-1).team.slice(1), [1, 2, 1, 2, 1]);
  assert.equal(plain.frames.filter((f) => f.kind === 'new').length, 4, 'every stop but the first is put on a team once');
  const loop = teamWalk(true);
  assert.equal(loop.answer, false);
  assert.equal(loop.reads, 5);
  assert.deepEqual(loop.clash, [2, 4]);
  const last = loop.frames.at(-1);
  assert.equal(last.kind, 'clash');
  assert.equal(last.team[2], last.team[4], 'both ends of the clash are on the same team');
});
