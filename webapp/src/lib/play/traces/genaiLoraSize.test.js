import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELS, TARGET_SETS, adapterParams, blockMatrixParams, fullBytes, loraBytes, shapes, size, totalParams } from './genaiLoraSize.js';

// The expected values are the output the lesson pasted from running lora_counts.py and lora_memory.py (lesson 12 of the training track, Section 4), and the numbers
// of its worked example (Section 3).

const pct = (n, d) => (100 * n) / d;

test('lora_counts.py: the seven matrices of a block hold 357,826,560 weights over 24 layers for Qwen2.5-0.5B and 6,979,321,856 over 32 layers for Llama-3-8B', () => {
  assert.equal(blockMatrixParams(MODELS.qwen), 357_826_560);
  assert.equal(blockMatrixParams(MODELS.llama), 6_979_321_856);
});

test('lora_counts.py, Qwen2.5-0.5B: every adapter count and percentage at r=8 and r=64 for the three sets of adapted matrices', () => {
  const want = [
    ['qv', 8, 540_672, '0.15'], ['qv', 64, 4_325_376, '1.21'],
    ['attention', 8, 1_081_344, '0.30'], ['attention', 64, 8_650_752, '2.42'],
    ['all', 8, 4_399_104, '1.23'], ['all', 64, 35_192_832, '9.84']
  ];
  for (const [set, r, n, p] of want) {
    assert.equal(adapterParams(MODELS.qwen, TARGET_SETS[set], r), n, `${set} r=${r}`);
    assert.equal(pct(n, 357_826_560).toFixed(2), p, `${set} r=${r} percent`);
  }
});

test('lora_counts.py, Llama-3-8B: every adapter count and percentage at r=8 and r=64 for the three sets of adapted matrices', () => {
  const want = [
    ['qv', 8, 3_407_872, '0.05'], ['qv', 64, 27_262_976, '0.39'],
    ['attention', 8, 6_815_744, '0.10'], ['attention', 64, 54_525_952, '0.78'],
    ['all', 8, 20_971_520, '0.30'], ['all', 64, 167_772_160, '2.40']
  ];
  for (const [set, r, n, p] of want) {
    assert.equal(adapterParams(MODELS.llama, TARGET_SETS[set], r), n, `${set} r=${r}`);
    assert.equal(pct(n, 6_979_321_856).toFixed(2), p, `${set} r=${r} percent`);
  }
});

test('Section 3 table, Llama-3-8B at r=16: 131,072 / 81,920 / 81,920 / 131,072 / 294,912 x 3, 1,310,720 a block, 41,943,040 in all, 0.52% of the model, about 84 MB', () => {
  const s = size('llama', TARGET_SETS.all, 16);
  assert.deepEqual(s.rows.map((r) => r.each), [131_072, 81_920, 81_920, 131_072, 294_912, 294_912, 294_912]);
  assert.deepEqual(shapes(MODELS.llama).k_proj, [4096, 1024]);
  assert.equal(s.oneBlock, 1_310_720);
  assert.equal(s.adapter, 41_943_040);
  assert.equal(s.total, 8_030_261_248);
  assert.equal(s.pctOfTotal.toFixed(2), '0.52');
  assert.equal(Math.round(s.fileMB), 84);
  // q_proj and v_proj only, the same rank: (131,072 + 81,920) x 32 = 6,815,744, about 0.08%
  const qv = size('llama', TARGET_SETS.qv, 16);
  assert.equal(qv.adapter, 6_815_744);
  assert.equal(qv.pctOfTotal.toFixed(2), '0.08');
});

test('lora_memory.py: parameter totals 494,032,768 and 8,030,261,248, adapters 8,798,208 and 41,943,040 at all-linear r=16', () => {
  assert.equal(totalParams(MODELS.qwen), 494_032_768);
  assert.equal(totalParams(MODELS.llama), 8_030_261_248);
  assert.equal(adapterParams(MODELS.qwen, TARGET_SETS.all, 16), 8_798_208);
  assert.equal(adapterParams(MODELS.llama, TARGET_SETS.all, 16), 41_943_040);
});

test('lora_memory.py: Qwen full 7.9 GB, LoRA 1.1 GB = base 1.0 + adapter 0.14, 7.0x; Llama full 128.5, LoRA 16.7 = 16.1 + 0.67, 7.7x', () => {
  const q = size('qwen', TARGET_SETS.all, 16);
  assert.equal(q.fullGB.toFixed(1), '7.9');
  assert.equal(q.loraGB.toFixed(1), '1.1');
  assert.equal(q.baseGB.toFixed(1), '1.0');
  assert.equal(q.adapterStateGB.toFixed(2), '0.14');
  assert.equal(q.ratio.toFixed(1), '7.0');
  const l = size('llama', TARGET_SETS.all, 16);
  assert.equal(l.fullGB.toFixed(1), '128.5');
  assert.equal(l.loraGB.toFixed(1), '16.7');
  assert.equal(l.baseGB.toFixed(1), '16.1');
  assert.equal(l.adapterStateGB.toFixed(2), '0.67');
  assert.equal(l.ratio.toFixed(1), '7.7');
  // the 12 GB / 24 GB reading of the lesson: full fine-tuning is far from 24 GB, LoRA is under it before activations
  assert.ok(l.fullGB > 24 && l.loraGB < 24);
});

test('the accounting is 16 bytes a parameter for full fine-tuning and 2 per base parameter plus 16 per adapter number for LoRA', () => {
  assert.equal(fullBytes(10), 160);
  assert.equal(loraBytes(10, 3), 20 + 48);
});

test('the numbers grow in a straight line with the rank: r=16 is twice r=8, and an empty set of matrices is an empty adapter', () => {
  for (const key of Object.keys(MODELS)) {
    for (const set of Object.values(TARGET_SETS)) {
      assert.equal(adapterParams(MODELS[key], set, 16), 2 * adapterParams(MODELS[key], set, 8));
    }
  }
  const none = size('llama', [], 16);
  assert.equal(none.adapter, 0);
  assert.equal(none.ratio.toFixed(1), (fullBytes(none.total) / loraBytes(none.total, 0)).toFixed(1));
  assert.equal(size('llama', TARGET_SETS.all, 1).perRank, 2_621_440, 'one unit of rank adds 2,621,440 numbers to the all-linear Llama adapter (41,943,040 / 16)');
});
