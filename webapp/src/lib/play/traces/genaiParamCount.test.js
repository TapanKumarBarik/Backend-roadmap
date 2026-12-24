import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, PRESET_KEYS, blockParams, blockParts, check, count, gap, lessonGap, parts, whichPreset } from './genaiParamCount.js';

// The expected numbers are what `gpt_family_parameter_counts.py` of lesson 07 (track 03, Section 2) printed when run: the formula column, the weight file column, the diff (0), the paper's Table 2 and
// file / paper (1.064, 1.028, 1.016, 1.010), and the split of GPT-2 small minus GPT-1 = 7,905,024. The embedding shares are the last column of the Section 3 table.

test('the five formula counts equal the weight files to the last parameter (diff 0)', () => {
  const printed = { gpt1: 116534784, gpt2s: 124439808, gpt2m: 354823168, gpt2l: 774030080, gpt2xl: 1557611200 };
  for (const key of PRESET_KEYS) {
    assert.equal(count(PRESETS[key]), printed[key], key);
    assert.equal(check(key).diff, 0, key);
    assert.equal(check(key).file, printed[key], key);
  }
});

test('file / paper is 1.064, 1.028, 1.016, 1.010 for the four GPT-2 sizes and none for GPT-1', () => {
  assert.equal(check('gpt1').ratio, null);
  assert.deepEqual(['gpt2s', 'gpt2m', 'gpt2l', 'gpt2xl'].map((k) => check(k).ratio.toFixed(3)), ['1.064', '1.028', '1.016', '1.010']);
  assert.deepEqual(['gpt2s', 'gpt2m', 'gpt2l', 'gpt2xl'].map((k) => check(k).paper), [117, 345, 762, 1542]);
});

test('GPT-2 small minus GPT-1 is 7,905,024: vocabulary 7,510,272, positions 393,216, final LayerNorm 1,536, the sum of the three', () => {
  const g = lessonGap();
  assert.deepEqual(g, { total: 7905024, vocabulary: 7510272, positions: 393216, finalNorm: 1536, sum: 7905024 });
  const full = gap(PRESETS.gpt2s, PRESETS.gpt1);
  assert.equal(full.blocks, 0, 'the twelve blocks are the same size');
  assert.equal(full.output, 0);
  assert.equal(full.sameBlocks, true);
});

test('the differences by part add up to the difference of the totals for any two shapes', () => {
  for (const a of PRESET_KEYS) for (const b of PRESET_KEYS) {
    const g = gap(PRESETS[a], PRESETS[b]);
    assert.equal(g.tokens + g.positions + g.blocks + g.finalNorm + g.output, g.total, `${a} - ${b}`);
    assert.equal(g.total, count(PRESETS[a]) - count(PRESETS[b]));
  }
  const untied = { ...PRESETS.gpt2s, tied: false };
  assert.equal(gap(untied, PRESETS.gpt2s).output, 50257 * 768);
  assert.equal(count(untied), 124439808 + 50257 * 768);
});

test('the embedding share (the last column of the Section 3 table) is 26.7%, 31.0%, 14.5%, 8.3%, 5.2%', () => {
  assert.deepEqual(PRESET_KEYS.map((k) => (100 * parts(PRESETS[k]).embeddingShare).toFixed(1)), ['26.7', '31.0', '14.5', '8.3', '5.2']);
});

test('a block is 12 d^2 + 13 d and its parts (attention, MLP, two LayerNorms) add up to it', () => {
  for (const d of [1, 64, 768, 1024, 1280, 1600]) {
    const b = blockParts(d);
    assert.equal(b.attention + b.mlp + b.norms, 12 * d * d + 13 * d);
    assert.equal(b.total, blockParams(d));
  }
  assert.equal(blockParams(768), 7087872);
  assert.equal(parts(PRESETS.gpt2s).blocks, 12 * 7087872);
});

test('the final LayerNorm toggle adds exactly 2 x width, and whichPreset finds a preset only when every field matches', () => {
  const g = { ...PRESETS.gpt1, finalNorm: true };
  assert.equal(count(g) - count(PRESETS.gpt1), 1536);
  assert.equal(whichPreset(PRESETS.gpt2m), 'gpt2m');
  assert.equal(whichPreset(g), null);
  assert.equal(whichPreset({ ...PRESETS.gpt2s, tied: false }), null);
});
