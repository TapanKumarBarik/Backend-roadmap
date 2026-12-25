import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, GIB, MIB, MODELS, SCENARIOS, counted, fits, largest, ledger, sequencesThatFit } from './genaiVramLedger.js';

// The expected columns are what the program of Section 4 of lesson 04 of track 05 printed (run again for this test, output identical), in MiB with thousands separators.
const mib = (x) => Math.round(x / MIB).toLocaleString('en-US');

test('the six scenarios: weights, gradients, optimizer, KV cache and counted total in MiB', () => {
  const expected = [
    ['690', '0', '0', '640', '1,330'],
    ['15,317', '0', '0', '512', '15,829'],
    ['3,829', '0', '0', '512', '4,341'],
    ['3,829', '0', '0', '8,192', '12,021'],
    ['513', '513', '1,026', '0', '2,053'],
    ['15,317', '15,317', '91,899', '0', '122,532']
  ];
  SCENARIOS.forEach((s, i) => {
    const l = ledger(s.model, s.mode, s.bpw, s.batch, s.ctx);
    assert.deepEqual([mib(l.weights), mib(l.gradients), mib(l.optimizer), mib(l.kv), mib(counted(l))], expected[i], s.label);
  });
});

test('fits 6,086 MiB: yes, NO, yes, NO, yes, NO; fits 80 GiB: yes, yes, yes, yes, yes, NO', () => {
  const ls = SCENARIOS.map((s) => ledger(s.model, s.mode, s.bpw, s.batch, s.ctx));
  assert.deepEqual(ls.map((l) => (fits(l, CARDS.laptop) ? 'yes' : 'NO')), ['yes', 'NO', 'yes', 'NO', 'yes', 'NO']);
  assert.deepEqual(ls.map((l) => (fits(l, CARDS.big) ? 'yes' : 'NO')), ['yes', 'yes', 'yes', 'yes', 'yes', 'NO']);
});

test('the worked example: 131,072 bytes of cache per token, 16 users of 4,096 tokens need 8,192 MiB, twice the 4-bit weights; training is about 8 times the weights', () => {
  assert.equal(MODELS.llama8b.kvPerToken, 131072);
  const l = ledger('llama8b', 'infer', 0.5, 16, 4096);
  assert.equal(l.kv / MIB, 8192);
  assert.equal(Math.round(l.kv / l.weights), 2);
  const t = ledger('llama8b', 'train', 2, 0, 0);
  assert.equal((counted(t) / t.weights).toFixed(1), '8.0');
});

test('the text: the 360M cache (640 MiB) is almost its weights (690), and float32 training of 135M is about four times its 513 MiB', () => {
  const a = ledger('smol360', 'infer', 2, 16, 1024);
  assert.deepEqual([mib(a.kv), mib(a.weights)], ['640', '690']);
  const b = ledger('smol135', 'train', 4, 0, 0);
  assert.equal((counted(b) / b.weights), 4);
});

test('sequences that fit (derived, not printed by the lesson): none when the weights alone are too big, and the largest category is the cache for the fourth scenario', () => {
  assert.equal(sequencesThatFit('llama8b', 2, 4096, CARDS.laptop), 0);
  assert.equal(sequencesThatFit('llama8b', 0.5, 4096, CARDS.laptop), 4);
  assert.equal(sequencesThatFit('llama8b', 0.5, 4096, CARDS.big), Math.floor((80 * GIB - MODELS.llama8b.params * 0.5) / (131072 * 4096)));
  const s = SCENARIOS[3];
  assert.equal(largest(ledger(s.model, s.mode, s.bpw, s.batch, s.ctx)), 'kv');
  assert.equal(largest(ledger('llama8b', 'train', 2, 0, 0)), 'optimizer');
});
