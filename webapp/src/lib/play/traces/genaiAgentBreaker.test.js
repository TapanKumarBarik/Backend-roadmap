import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, outage, simulate } from './genaiAgentBreaker.js';

// The expected rows are what Program 2, Part 3 of lesson 06 printed (3 failures, 30 s cooldown, every timed-out call costs 2.0 s, a refused call waits 10 s before the next).
const line = (r) => `t=${r.t.toFixed(1).padStart(5)} call ${r.call}: ${r.outcome}${r.outcome === 'refused' ? ' at once' : r.outcome === 'failed' ? ' after 2.0 s' : ''} (breaker ${r.state})`;

test('the lesson\'s run: 12 attempted calls, 6 reach the upstream, the breaker opens at call 3, probes at t = 36 and closes at call 11', () => {
  const r = simulate();
  assert.deepEqual(DEFAULTS, { limit: 3, cooldown: 30, failures: 4, calls: 12, timeout: 2, gap: 10 });
  assert.deepEqual(r.rows.map(line), [
    't=  2.0 call 1: failed after 2.0 s (breaker CLOSED)',
    't=  4.0 call 2: failed after 2.0 s (breaker CLOSED)',
    't=  6.0 call 3: failed after 2.0 s (breaker OPEN)',
    't=  6.0 call 4: refused at once (breaker OPEN)',
    't= 16.0 call 5: refused at once (breaker OPEN)',
    't= 26.0 call 6: refused at once (breaker OPEN)',
    't= 38.0 call 7: failed after 2.0 s (breaker OPEN)',
    't= 38.0 call 8: refused at once (breaker OPEN)',
    't= 48.0 call 9: refused at once (breaker OPEN)',
    't= 58.0 call 10: refused at once (breaker OPEN)',
    't= 68.0 call 11: ok (breaker CLOSED)',
    't= 68.0 call 12: ok (breaker CLOSED)'
  ]);
  assert.equal(r.reached, 6, 'upstream calls actually made: 6 of 12 attempts');
  assert.equal(r.refused, 6);
  assert.equal(r.firstOpen, 3);
  assert.equal(r.waited, 8, 'four timed-out calls of 2.0 s');
  assert.equal(r.rows[6].probe, true, 'call 7 is the half-open probe (cooldown 30 s passed at t = 36)');
  assert.equal(r.rows[10].probe, true, 'call 11 is the probe that works');
});

test('lab step 3: limit 2, cooldown 10 opens at call 2 and lets 9 of the 12 calls reach the upstream (the same program, run)', () => {
  const r = simulate({ limit: 2, cooldown: 10 });
  assert.equal(r.firstOpen, 2);
  assert.equal(r.reached, 9);
  assert.deepEqual(r.rows.map((x) => `${x.call}:${x.t}:${x.outcome}:${x.state}`), [
    '1:2:failed:CLOSED', '2:4:failed:OPEN', '3:4:refused:OPEN', '4:16:failed:OPEN', '5:16:refused:OPEN', '6:28:failed:OPEN', '7:28:refused:OPEN',
    '8:38:ok:CLOSED', '9:38:ok:CLOSED', '10:38:ok:CLOSED', '11:38:ok:CLOSED', '12:38:ok:CLOSED'
  ]);
});

test('a limit that is never reached never opens: 2 failures against a limit of 3 and the upstream is healthy at call 3', () => {
  const r = simulate({ failures: 2 });
  assert.equal(r.firstOpen, null);
  assert.equal(r.reached, 12);
  assert.deepEqual(r.rows.map((x) => x.outcome), ['failed', 'failed', ...Array(10).fill('ok')]);
});

test('a failure in the half-open state goes straight back to open, whatever the limit (limit 5, 8 failures)', () => {
  const r = simulate({ limit: 5, cooldown: 5, failures: 8 });
  assert.equal(r.firstOpen, 5);
  const probes = r.rows.filter((x) => x.probe);
  assert.ok(probes.length >= 1 && probes.every((x) => x.outcome !== 'failed' || x.state === 'OPEN'));
});

test('the worked example: 200 turns, 3 tries, 2.0 s is 1,200 worker-seconds; a breaker opening after 3 failures pays 6 and refuses 197 turns, saving 1,194', () => {
  assert.deepEqual(outage(), { without: 1200, paid: 6, saved: 1194, refusedTurns: 197 });
  assert.equal(outage({ limit: 5 }).saved, 1190);
});
