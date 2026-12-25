import test from 'node:test';
import assert from 'node:assert/strict';
import { DEVICES, MODELS, MEASURED, LESSON_BATCHES, aiMatmul, aiElementwise, attainable, decodeStep, lastMemoryBatch, layerBreakEven, operations, ridge, sweepIntensity } from './genaiRoofline.js';

// The expected numbers are what the program of Section 4 of lesson 03 of track 05 printed (run again for this test, output identical), and Section 5's measured sweep.

const f = (x, d) => x.toFixed(d);

test('the first line: NVIDIA table check, 315.1, 1.00 and 0.25', () => {
  assert.equal(f(aiMatmul(512, 1024, 4096, 2), 1), '315.1');
  assert.equal(f(aiMatmul(1, 1024, 4096, 2), 2), '1.00');
  assert.equal(1 / (2 * 2), 0.25);
});

test('ridge points: 153 on the A100, 295 on the H100, 96 on the laptop', () => {
  assert.deepEqual(['a100', 'h100', 'laptop'].map((k) => Math.round(ridge(DEVICES[k]))), [153, 295, 96]);
});

test('five operations on three devices: intensity, attainable TFLOP/s, share of peak, bound', () => {
  const expected = {
    a100: [['0.17', '0.34', '0.1%', 'memory'], ['1.00', '2.04', '0.7%', 'memory'], ['85.33', '173.99', '55.8%', 'memory'], ['341.33', '312.00', '100.0%', 'compute'], ['2730.67', '312.00', '100.0%', 'compute']],
    h100: [['0.17', '0.56', '0.1%', 'memory'], ['1.00', '3.35', '0.3%', 'memory'], ['85.33', '285.87', '28.9%', 'memory'], ['341.33', '989.50', '100.0%', 'compute'], ['2730.67', '989.50', '100.0%', 'compute']],
    laptop: [['0.17', '0.04', '0.2%', 'memory'], ['1.00', '0.23', '1.0%', 'memory'], ['85.33', '19.97', '89.1%', 'memory'], ['341.33', '22.40', '100.0%', 'compute'], ['2730.67', '22.40', '100.0%', 'compute']]
  };
  for (const key of Object.keys(expected)) {
    const dev = DEVICES[key];
    const got = operations().map(({ ai }) => { const a = attainable(dev, ai); return [f(ai, 2), f(a.roof / 1e12, 2), `${f(a.share * 100, 1)}%`, a.bound]; });
    assert.deepEqual(got, expected[key], key);
  }
  assert.equal(aiElementwise(2), 1 / 6);
});

test('the lesson prints "matmul 256^3 ... memory" on every device and the add at 0.1% of the H100 peak', () => {
  const ops = operations();
  for (const key of ['a100', 'h100', 'laptop']) assert.equal(attainable(DEVICES[key], ops[2].ai).bound, 'memory');
  assert.equal(f(attainable(DEVICES.h100, ops[0].ai).share * 100, 1), '0.1');
});

test('the break-even batch of a 4,096-wide layer: 166, 346 and 101', () => {
  assert.deepEqual(['a100', 'h100', 'laptop'].map((k) => layerBreakEven(DEVICES[k])), [166, 346, 101]);
});

test('decode steps of the 7B model on the H100: 4.179 ms until B = 256 and 14.488 ms at 1,024', () => {
  const expected = { 1: ['4.179', '239', '239', 'memory'], 8: ['4.179', '1,914', '239', 'memory'], 64: ['4.179', '15,314', '239', 'memory'], 256: ['4.179', '61,257', '239', 'memory'], 1024: ['14.488', '70,679', '69', 'compute'] };
  for (const B of LESSON_BATCHES) {
    const s = decodeStep(DEVICES.h100, MODELS.b7, B);
    assert.deepEqual([f(s.step * 1e3, 3), Math.round(s.total).toLocaleString('en-US'), Math.round(s.perUser).toLocaleString('en-US'), s.bound], expected[B], `B=${B}`);
  }
});

test('decode steps of SmolLM2-135M on the laptop: 1.150 ms to B = 64, then compute-bound (3.075 and 12.299 ms)', () => {
  const expected = { 1: ['1.150', '870', '870', 'memory'], 8: ['1.150', '6,958', '870', 'memory'], 64: ['1.150', '55,667', '870', 'memory'], 256: ['3.075', '83,262', '325', 'compute'], 1024: ['12.299', '83,262', '81', 'compute'] };
  for (const B of LESSON_BATCHES) {
    const s = decodeStep(DEVICES.laptop, MODELS.smol, B);
    assert.deepEqual([f(s.step * 1e3, 3), Math.round(s.total).toLocaleString('en-US'), Math.round(s.perUser).toLocaleString('en-US'), s.bound], expected[B], `B=${B}`);
  }
});

test('the last memory-bound batch: about 295 for the 7B model on the H100 (the lesson says B is about 295), 95 for SmolLM2 on the laptop (between 64 and 256)', () => {
  assert.equal(lastMemoryBatch(DEVICES.h100, MODELS.b7), 295);
  assert.equal(lastMemoryBatch(DEVICES.laptop, MODELS.smol), 95);
  for (const [dk, mk] of [['h100', 'b7'], ['laptop', 'smol'], ['a100', 'b7']]) {
    const last = lastMemoryBatch(DEVICES[dk], MODELS[mk]);
    assert.equal(decodeStep(DEVICES[dk], MODELS[mk], last).bound, 'memory');
    assert.equal(decodeStep(DEVICES[dk], MODELS[mk], last + 1).bound, 'compute');
  }
});

test('the 7B model on the H100: memory time 4.18 ms, arithmetic 0.014 ms at B = 1', () => {
  const s = decodeStep(DEVICES.h100, MODELS.b7, 1);
  assert.equal(f(s.memory * 1e3, 2), '4.18');
  assert.equal(f(s.compute * 1e3, 3), '0.014');
});

test('the measured sweep agrees with itself: intensity, bound and the 112x gain of the text', () => {
  const ai = { 1: '1.00', 2: '2.00', 4: '4.00', 8: '7.98', 16: '15.94', 32: '31.75', 64: '63.02', 128: '124.12', 256: '240.94', 512: '455.11', 1024: '819.20', 2048: '1365.33' };
  for (const row of MEASURED) {
    assert.equal(f(sweepIntensity(row.B), 2), ai[row.B], `intensity at ${row.B}`);
    assert.equal(sweepIntensity(row.B) * 234e9 >= 22.4e12 ? 'compute' : 'memory', row.bound, `bound at ${row.B}`);
    assert.ok(Math.abs(row.total - row.B / (row.ms / 1e3)) / row.total < 0.01, `tokens/s at ${row.B}`);
    assert.ok(Math.abs(row.tflops - (2 * row.B * 8192 * 8192) / (row.ms / 1e3) / 1e12) < 0.02, `TFLOP/s at ${row.B}`);
  }
  assert.equal(Math.round(MEASURED[7].total / MEASURED[0].total), 112);
  assert.equal(f(MEASURED[7].ms / MEASURED[0].ms, 2), '1.15');
});
