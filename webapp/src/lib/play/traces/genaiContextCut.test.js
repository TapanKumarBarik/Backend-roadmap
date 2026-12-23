import test from 'node:test';
import assert from 'node:assert/strict';
import { MEASURED, MEMORY_GB, firstCutRepeats, promptTokens, send } from './genaiContextCut.js';

// The expected numbers are the ones printed in lesson 13 (Step 5 and its "Change one thing and predict").

test('the counting rule is 5 tokens a repeat and 29 for the wrapper: 100 repeats are 529 tokens, 800 are 4,029, 1,000 are 5,029, 813 are 4,094 and 814 are 4,099', () => {
  assert.deepEqual([100, 800, 1000, 813, 814].map(promptTokens), [529, 4029, 5029, 4094, 4099]);
});

test('every row the lesson prints for the 4,096 window is reproduced: 529, 4,029 and 4,094 pass whole; 4,099, 5,029 and 15,029 come back as 2,050', () => {
  for (const [repeats, reported] of MEASURED[4096]) assert.equal(send(repeats, 4096).reported, reported, `${repeats} repeats`);
  assert.deepEqual([100, 800, 813].map((n) => send(n).cut), [false, false, false]);
  assert.deepEqual([814, 1000, 3000].map((n) => send(n).cut), [true, true, true]);
  assert.equal(send(3000).sent, 15029);
});

test('813 repeats pass whole and 814 are cut: three tokens over the window lose 2,049 tokens, half of the prompt', () => {
  const pass = send(813);
  const over = send(814);
  assert.deepEqual([pass.sent, pass.reported, pass.lost], [4094, 4094, 0]);
  assert.deepEqual([over.sent, over.reported, over.over, over.lost], [4099, 2050, 3, 2049]);
  assert.equal(Math.round(over.lostShare * 1000) / 10, 50);
  assert.equal(firstCutRepeats(4096), 814);
});

test('the request succeeds in every case, with no error: only the token count differs', () => {
  for (const n of [0, 100, 814, 3000]) { const r = send(n); assert.equal(r.status, 200); assert.equal(r.error, null); }
});

test('the server log of the lesson for 1,000 repeats: truncating input prompt limit=2050 prompt=5029 keep=4 new=2050; no log line when nothing was cut', () => {
  assert.equal(send(1000).log, 'truncating input prompt limit=2050 prompt=5029 keep=4 new=2050');
  assert.equal(send(100).log, null);
});

test('a window of 8,192 holds the 1,000-repeat prompt whole (5,029), as num_ctx 8192 did; the first cut there is at 1,633 repeats (8,194 tokens)', () => {
  const r = send(1000, 8192);
  assert.deepEqual([r.cut, r.reported, r.basis], [false, 5029, 'measured']);
  assert.equal(firstCutRepeats(8192), 1633);
  assert.equal(promptTokens(1633), 8194);
});

test('what the lesson did not measure is labelled as a guess: a cut at 8,192 uses the half-window rule; a cut at 4,096 is a measured or a rule row', () => {
  assert.equal(send(2000, 8192).basis, 'guess');
  assert.equal(send(2000, 8192).reported, 4098);
  assert.equal(send(1000, 4096).basis, 'measured');
  assert.equal(send(900, 4096).basis, 'rule');
  assert.equal(send(814, 4096).basis, 'measured');
});

test('the memory of the window: 1.5 GB at 4,096 and 1.7 GB at 8,192, as ollama ps showed', () => {
  assert.deepEqual(MEMORY_GB, { 4096: 1.5, 8192: 1.7 });
});

test('the kept part is the 4 tokens of keep=4 plus the rest from the end', () => {
  const r = send(1000);
  assert.deepEqual([r.head, r.tail, r.head + r.tail], [4, 2046, 2050]);
  assert.deepEqual([send(100).head, send(100).tail], [529, 0]);
});
