import test from 'node:test';
import assert from 'node:assert/strict';
import { callsBy, replay, startsOf, summaryLine, visible } from './genaiLcResume.js';

// The expected lines are the output of lesson 16's Lab step 1, copied from the lesson text:
//   one node : model calls = 2 | the human saw 'Send this? draft number 1' | the state ends with 'draft number 2'
//   two nodes: model calls = 1 | the human saw 'Send this? draft number 1' | the state ends with 'draft number 1'
// Program 1 of the same lesson printed "times the node body started: 2 (once for the pause, once for the resume)".

test('one node: two model calls, the human saw draft 1, the state ends with draft 2', () => {
  assert.equal(summaryLine(replay('one')), "one node : model calls = 2 | the human saw 'Send this? draft number 1' | the state ends with 'draft number 2'");
});

test('two nodes: one model call, the human saw draft 1, the state ends with draft 1', () => {
  assert.equal(summaryLine(replay('two')), "two nodes: model calls = 1 | the human saw 'Send this? draft number 1' | the state ends with 'draft number 1'");
});

test('the node that asks is started twice, once for the pause and once for the resume', () => {
  for (const layout of ['one', 'two']) {
    const r = replay(layout);
    assert.deepEqual([0, 1, 2, 3].map((i) => startsOf(r, i)), [0, 1, 1, 2], layout);
  }
});

test('model calls by step: one node 0, 1, 1, 2 and two nodes 0, 1, 1, 1', () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => callsBy(replay('one'), i)), [0, 1, 1, 2]);
  assert.deepEqual([0, 1, 2, 3].map((i) => callsBy(replay('two'), i)), [0, 1, 1, 1]);
});

test('while the person thinks (step 2) nothing new has run, and step 3 adds the second call only', () => {
  const r = replay('one');
  assert.equal(visible(r, 2).length, visible(r, 1).length);
  assert.ok(visible(r, 3).length > visible(r, 2).length);
  assert.ok(visible(r, 3).slice(visible(r, 2).length).every((e) => e.call === 2));
});

test('in two nodes the write node is checkpointed before the pause and does not run again', () => {
  const r = replay('two');
  assert.deepEqual(r.events.filter((e) => e.node === 'write').map((e) => e.call), [1, 1, 1]);
  assert.ok(r.events.some((e) => e.kind === 'saved' && /draft number 1/.test(e.text)));
});
