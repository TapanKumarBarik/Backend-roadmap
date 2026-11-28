import test from 'node:test';
import assert from 'node:assert/strict';
import { ISOLATION_LEVELS, simulateMvcc } from './mvccEngine.js';

test('Dirty read occurs in READ UNCOMMITTED and is prevented in READ COMMITTED', () => {
  const bad = simulateMvcc('dirty-read', ISOLATION_LEVELS.READ_UNCOMMITTED);
  assert.equal(bad.prevented, false);
  assert.match(bad.anomalyObserved, /DIRTY READ/);

  const good = simulateMvcc('dirty-read', ISOLATION_LEVELS.READ_COMMITTED);
  assert.equal(good.prevented, true);
});

test('Non-repeatable read occurs in READ COMMITTED and is prevented in REPEATABLE READ', () => {
  const bad = simulateMvcc('non-repeatable', ISOLATION_LEVELS.READ_COMMITTED);
  assert.equal(bad.prevented, false);
  assert.match(bad.anomalyObserved, /NON-REPEATABLE READ/);

  const good = simulateMvcc('non-repeatable', ISOLATION_LEVELS.REPEATABLE_READ);
  assert.equal(good.prevented, true);
});

test('Phantom read occurs in READ COMMITTED and is prevented by MVCC snapshot in REPEATABLE READ / SERIALIZABLE', () => {
  const bad = simulateMvcc('phantom-read', ISOLATION_LEVELS.READ_COMMITTED);
  assert.equal(bad.prevented, false);
  assert.match(bad.anomalyObserved, /PHANTOM READ/);

  const good = simulateMvcc('phantom-read', ISOLATION_LEVELS.SERIALIZABLE);
  assert.equal(good.prevented, true);
});

test('Deadlock scenario detects wait-for cycle and aborts victim transaction', () => {
  const res = simulateMvcc('deadlock', ISOLATION_LEVELS.READ_COMMITTED);
  assert.equal(res.deadlockAborted, true);
  assert.match(res.anomalyObserved, /DEADLOCK/);
});
