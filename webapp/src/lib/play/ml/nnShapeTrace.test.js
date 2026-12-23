import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BATCHES, BUGS, PRESETS, rowWidth, totals, trace } from './nnShapeTrace.js';

test('a correct network: shapes chain and the output is (batch, last width)', () => {
  const t = trace({ batch: 5, widths: PRESETS.digits });
  assert.equal(t.verdict, 'ok');
  assert.deepEqual(t.output, [5, 10]);
  assert.deepEqual(t.rows.map((r) => r.z), [[5, 32], [5, 16], [5, 10]]);
  assert.deepEqual(t.rows.map((r) => r.w), [[64, 32], [32, 16], [16, 10]]);
});

test('counts equal the numbers printed by the lesson programs', () => {
  // lesson program 3: widths 64-32-16-10, a batch of 5 -> 2,778 parameters and 13,600 multiply-adds
  const a = totals(5, PRESETS.digits);
  assert.equal(a.params, 2778);
  assert.equal(a.macs, 13600);
  assert.equal(trace({ batch: 5, widths: PRESETS.digits }).rows.reduce((s, r) => s + r.macs, 0), 13600);
  // the memory program: 64-256-128-10, batch 256 -> 50,826 parameters, 12,910,592 multiply-adds, 468,992 bytes of input plus every output
  const b = totals(256, [64, 256, 128, 10]);
  assert.equal(b.params, 50826);
  assert.equal(b.macs, 12910592);
  assert.equal(b.flops, 25821184);
  assert.equal(b.kept, 468992);
  assert.equal(b.weightBytes, 203304);
});

test('no flatten: one row of pixels reaches the first layer, with the text NumPy prints', () => {
  assert.equal(rowWidth(64), 8);
  assert.equal(rowWidth(784), 28);
  const t = trace({ batch: 32, widths: PRESETS.wide, bug: 'no-flatten' });
  assert.equal(t.verdict, 'error');
  assert.equal(t.failedAt, 1);
  assert.equal(t.rows[0].error, 'matmul: Input operand 1 has a mismatch in its core dimension 0, with gufunc signature (n?,k),(k,m?)->(n?,m?) (size 784 is different from 28)');
  assert.equal(t.output, null);
});

test('weights stored (out, in): an error at the first layer whose sizes differ, silent where input and output widths are equal', () => {
  const t = trace({ batch: 8, widths: PRESETS.digits, bug: 'weights-out-in' });
  assert.equal(t.failedAt, 1);
  assert.match(t.rows[0].error, /\(size 32 is different from 64\)/);
  const e = trace({ batch: 8, widths: PRESETS.equal, bug: 'weights-out-in' });
  assert.deepEqual(e.rows.map((r) => r.status), ['silent', 'silent', 'error']);
  assert.equal(e.failedAt, 3);
  assert.match(e.rows[2].error, /\(size 10 is different from 64\)/);
});

test('bias of shape (B,): an error unless B equals the width, silent when it does, and a lone number when B is 1', () => {
  const t32 = trace({ batch: 32, widths: PRESETS.digits, bug: 'bias-per-sample' });
  assert.deepEqual(t32.rows.map((r) => r.status), ['silent', 'error']);
  assert.equal(t32.rows[1].error, 'operands could not be broadcast together with shapes (32,16) (32,)');
  const t16 = trace({ batch: 16, widths: PRESETS.digits, bug: 'bias-per-sample' });
  assert.equal(t16.rows[0].status, 'error');
  assert.equal(t16.rows[0].error, 'operands could not be broadcast together with shapes (16,32) (16,)');
  const t1 = trace({ batch: 1, widths: PRESETS.digits, bug: 'bias-per-sample' });
  assert.equal(t1.verdict, 'silent');
  assert.ok(t1.rows.every((r) => r.why === 'bias-one'));
});

test('batch transposed: an error unless the batch size equals the input width, in which case the output shape is even right', () => {
  const t = trace({ batch: 32, widths: PRESETS.digits, bug: 'batch-transposed' });
  assert.equal(t.failedAt, 1);
  assert.match(t.rows[0].error, /\(size 64 is different from 32\)/);
  const s = trace({ batch: 64, widths: PRESETS.digits, bug: 'batch-transposed' });
  assert.equal(s.verdict, 'silent');
  assert.deepEqual(s.output, [64, 10]);
  assert.equal(s.rows[0].why, 'batch-transposed');
});

test('every bug with every batch and preset returns a verdict and never throws', () => {
  for (const widths of Object.values(PRESETS)) {
    for (const batch of BATCHES) {
      for (const bug of BUGS) {
        const t = trace({ batch, widths, bug });
        assert.ok(['ok', 'silent', 'error'].includes(t.verdict));
        if (bug === 'none') assert.equal(t.verdict, 'ok');
        if (t.verdict === 'error') assert.equal(t.rows.at(-1).status, 'error');
      }
    }
  }
});
