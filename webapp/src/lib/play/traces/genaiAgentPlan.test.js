import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_SECONDS, PLAN, criticalPath, schedule, topoLevels } from './genaiAgentPlan.js';

// The expected values are what Program 1 and the lab of lesson 08 printed.

test('the lesson\'s plan: waves [t1 t2 t3] [t4 t6] [t5]; 26 s one at a time, 18 s wave by wave, 15 s on the critical path t3 -> t6 -> t5', () => {
  assert.deepEqual(topoLevels(PLAN), [['t1', 't2', 't3'], ['t4', 't6'], ['t5']]);
  const s = schedule(LESSON_SECONDS);
  assert.deepEqual([s.sequential, s.waveTotal, s.critical, s.path], [26, 18, 15, ['t3', 't6', 't5']]);
  assert.deepEqual(s.waveLen, [6, 7, 5], 'max(4, 6, 3) + max(1, 7) + 5');
  assert.equal(s.barrier, 3, 'the cost of the barrier between waves');
  assert.deepEqual(criticalPath(LESSON_SECONDS), [15, ['t3', 't6', 't5']]);
  assert.deepEqual(s.tied, []);
});

test('t6 starts at second 3 when it only waits for t3, and at second 6 when it waits for its wave', () => {
  const t6 = schedule(LESSON_SECONDS).rows.find((r) => r.id === 't6');
  assert.deepEqual([t6.asapStart, t6.waveStart, t6.wave], [3, 6, 2]);
});

test('lab step 2: with t6 at 2 s the critical path becomes t2 -> t4 -> t5 at 12 s', () => {
  const s = schedule({ ...LESSON_SECONDS, t6: 2 });
  assert.deepEqual([s.critical, s.path], [12, ['t2', 't4', 't5']]);
  assert.equal(s.waveTotal, 6 + 2 + 5, 'the waves now wait for t2 (6 s), then t6 (2 s), then t5');
  assert.deepEqual(criticalPath({ ...LESSON_SECONDS, t6: 7 }), [15, ['t3', 't6', 't5']]);
});

test('only tasks on the critical path make the plan faster: halving t4 changes nothing (it has slack 3 s), halving t6 does', () => {
  const base = schedule(LESSON_SECONDS);
  assert.equal(schedule({ ...LESSON_SECONDS, t4: 0.5 }).critical, 15);
  assert.equal(schedule({ ...LESSON_SECONDS, t6: 3.5 }).critical, 12, 'shortening t6 only helps until t2 -> t4 -> t5 (12 s) takes over');
  const slack = Object.fromEntries(base.rows.map((r) => [r.id, r.slack]));
  assert.deepEqual(slack, { t1: 5, t2: 3, t3: 0, t4: 3, t5: 0, t6: 0 });
});

test('a tie is reported: t1 at 6 s makes t1 -> t4 -> t5 as long as t2 -> t4 -> t5 and the lesson\'s tie-break keeps the first', () => {
  const s = schedule({ ...LESSON_SECONDS, t1: 6, t3: 1, t6: 1 });
  assert.equal(s.critical, 12);
  assert.deepEqual(s.path, ['t1', 't4', 't5']);
  assert.deepEqual(s.tied, ['t2']);
});

test('a cycle has no order', () => {
  assert.equal(topoLevels([{ id: 'a', depends_on: ['b'] }, { id: 'b', depends_on: ['a'] }]), null);
});
