import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, GIB, MODELS, kvPerToken, mhaFactor, paramCount, parts, plan, pyFixed, sequencesThatFit, whichPreset } from './genaiConfigMemory.js';

// The expected numbers are what the program of Section 4 of lesson 05 of track 05 printed (run again for this test, output identical).
const by = (key) => MODELS.find((m) => m.key === key);
const f = pyFixed;

test('A: the formula against the repository files (bytes / 2): nine models differ by 0, Llama-2-7B by -4,096', () => {
  const formula = [134515008, 361821120, 494032768, 1235814400, 6738415616, 7241732096, 7615616512, 8030261248, 70553706496, 46702792704];
  const files = [134515008, 361821120, 494032768, 1235814400, 6738419712, 7241732096, 7615616512, 8030261248, 70553706496, 46702792704];
  MODELS.forEach((m, i) => {
    assert.equal(paramCount(m), formula[i], m.name);
    assert.equal(m.files / 2, files[i], m.name);
    assert.equal(paramCount(m) - m.files / 2, i === 4 ? -4096 : 0, m.name);
  });
});

test('A: Qwen2.5-7B without its bias terms is 129,024 short (28 layers x (3,584 + 512 + 512)), and the parts add up to the total', () => {
  const q = by('qwen7');
  const without = paramCount({ ...q, qkvBias: false });
  assert.equal(without, 7615487488);
  assert.equal(without - q.files / 2, -129024);
  for (const m of MODELS) {
    const p = parts(m);
    assert.equal(p.embed + p.output + p.attention + p.mlp + p.router + p.norms, p.total, m.name);
  }
});

test('B: memory at 16, 8 and 4 bits, KV bytes per token, the MHA factor, the 4K x 1 and 32K x 8 caches, and 16 bytes per parameter for training', () => {
  const expected = {
    smol135: ['0.13', '0.25', '0.13', '0.06', 23040, 3, '0.09', '5.6', '2.0'],
    smol360: ['0.36', '0.67', '0.34', '0.17', 40960, 3, '0.16', '10.0', '5.4'],
    qwen05: ['0.49', '0.92', '0.46', '0.23', 12288, 7, '0.05', '3.0', '7.4'],
    llama1b: ['1.24', '2.30', '1.15', '0.58', 32768, 4, '0.12', '8.0', '18.4'],
    llama2: ['6.74', '12.55', '6.28', '3.14', 524288, 1, '2.00', '128.0', '100.4'],
    mistral: ['7.24', '13.49', '6.74', '3.37', 131072, 4, '0.50', '32.0', '107.9'],
    qwen7: ['7.62', '14.19', '7.09', '3.55', 57344, 7, '0.22', '14.0', '113.5'],
    llama3: ['8.03', '14.96', '7.48', '3.74', 131072, 4, '0.50', '32.0', '119.7'],
    llama70: ['70.55', '131.42', '65.71', '32.85', 327680, 8, '1.25', '80.0', '1051.3'],
    mixtral: ['46.70', '86.99', '43.50', '21.75', 131072, 4, '0.50', '32.0', '695.9']
  };
  for (const m of MODELS) {
    const p = paramCount(m);
    const kv = kvPerToken(m);
    assert.deepEqual([f(p / 1e9, 2), f((p * 2) / GIB, 2), f(p / GIB, 2), f((p * 0.5) / GIB, 2), kv, mhaFactor(m), f((kv * 4096) / GIB, 2), f((kv * 32768 * 8) / GIB, 1), f((p * 16) / GIB, 1)], expected[m.key], m.name);
  }
});

test('C: Mixtral total 46.70B (87.0 GiB in 16 bits), active per token 12.88B (24.0 GiB)', () => {
  const m = by('mixtral');
  assert.deepEqual([f(paramCount(m) / 1e9, 2), f((paramCount(m) * 2) / GIB, 1), f(paramCount(m, true) / 1e9, 2), f((paramCount(m, true) * 2) / GIB, 1)], ['46.70', '87.0', '12.88', '24.0']);
  assert.ok(parts(m).router > 0);
  assert.equal(parts(by('mistral')).router, 0);
});

test('D: sequences of 4,096 tokens that fit, on an 80 GiB card and on the 6,086 MiB laptop GPU', () => {
  const big = [906, 506, 1683, 617, 32, 127, 287, 124, 0, 0];
  const laptop = [64, 32, 103, 25, 0, 0, 0, 0, 0, 0];
  MODELS.forEach((m, i) => {
    assert.equal(sequencesThatFit(m, CARDS.big, 4096), big[i], `${m.name} on 80 GiB`);
    assert.equal(sequencesThatFit(m, CARDS.laptop, 4096), laptop[i], `${m.name} on the laptop`);
  });
});

test('E: Mistral-7B, 10 users of 8,192 tokens: 13.49 + 10.00 + 2.70 = 26.19 GiB; the cache of a model with g = 32 would be 4 times larger (40 GiB)', () => {
  const m = by('mistral');
  const e = plan(m, 10, 8192);
  assert.deepEqual([f(e.weights / GIB, 2), f(e.kv / GIB, 2), f(e.overhead / GIB, 2), f(e.total / GIB, 2)], ['13.49', '10.00', '2.70', '26.19']);
  assert.equal(kvPerToken(m), 131072);
  const mha = plan({ ...m, kvHeads: 32 }, 10, 8192);
  assert.equal(f(mha.kv / GIB, 0), '40');
});

test('worked example, Step 2: 41,943,040 attention and 176,160,768 MLP parameters per layer, one layer 218,112,000, the whole 7,241,732,096', () => {
  const m = by('mistral');
  const p = parts(m);
  assert.equal(p.attention / 32, 41943040);
  assert.equal(p.mlp / 32, 176160768);
  assert.equal((p.attention + p.mlp + 32 * 2 * 4096) / 32, 218112000);
  assert.equal(p.embed + p.output, 262144000);
  assert.equal(p.total, 7241732096);
  assert.equal(f((paramCount(m) * 16) / GIB, 1), '107.9');
});

test('presets are recognised, and a changed field is not', () => {
  assert.equal(whichPreset(by('llama3')).name, 'Llama-3-8B');
  assert.equal(whichPreset({ ...by('llama3'), layers: 31 }), null);
});

test('pyFixed rounds exact halves to even like Python and everything else like toFixed', () => {
  assert.equal(pyFixed(0.125, 2), '0.12');
  assert.equal(pyFixed(0.375, 2), '0.38');
  assert.equal(pyFixed(2.5, 0), '2');
  assert.equal(pyFixed(3.5, 0), '4');
  assert.equal(pyFixed(1.005, 2), '1.00');
  assert.equal(pyFixed(7241732096 / 1e9, 2), '7.24');
});
