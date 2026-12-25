// The roofline of lesson 03 of track 05 (memory hierarchy and bandwidth): arithmetic intensity, the ridge point, and one decode step as a time, with the batch size as the
// variable. Written to give the numbers of that lesson's Section 4 program (the intensity formulas, the five operations on three devices, the break-even batch of a 4,096-wide
// layer, the decode tables) and the measured sweep of its Section 5 (copied from the lesson's output: a measurement cannot be recomputed).

/** Dense 16-bit tensor peak (FLOP/s) and memory bandwidth (bytes/s). The laptop's two roofs are the lesson's own measurements, one run; the others are datasheet values. */
export const DEVICES = {
  a100: { name: 'A100 80GB SXM (datasheet)', peak: 312e12, bw: 2039e9 },
  h100: { name: 'H100 SXM (product page)', peak: 989.5e12, bw: 3350e9 },
  laptop: { name: 'this laptop GPU, measured', peak: 22.4e12, bw: 234e9 }
};
export const DEVICE_KEYS = ['a100', 'h100', 'laptop'];

/** The two models of the lesson's decode tables: parameters, and bytes of weights in 16 bits. */
export const MODELS = {
  b7: { name: '7B model in 16 bits (14 GB)', params: 7e9, bytes: 14e9 },
  smol: { name: 'SmolLM2-135M in bf16 (0.27 GB)', params: 134_515_008, bytes: 269_030_016 }
};
export const MODEL_KEYS = ['b7', 'smol'];

/** Batch sizes the slider visits: 1, 2, 4 ... 2048 (the lesson's measured sweep uses these). */
export const BATCHES = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];

/** FLOPs per byte of an (m x k)(k x n) matmul with `b` bytes per value: each operand read once, the result written once. */
export const aiMatmul = (m, k, n, b) => (2 * m * k * n) / (b * (m * k + k * n + m * n));
/** c = a + b: one FLOP, three values moved. */
export const aiElementwise = (b) => 1 / (3 * b);

/** FLOP/byte at which the memory roof meets the compute roof. */
export const ridge = (dev) => dev.peak / dev.bw;

/** The five operations of the lesson's table, with their intensity in 16 bits. */
export function operations() {
  return [
    { name: 'elementwise add (fp16)', ai: aiElementwise(2) },
    { name: 'matrix-vector 8192^2', ai: aiMatmul(8192, 8192, 1, 2) },
    { name: 'matmul 256^3', ai: aiMatmul(256, 256, 256, 2) },
    { name: 'matmul 1024^3', ai: aiMatmul(1024, 1024, 1024, 2) },
    { name: 'matmul 8192^3', ai: aiMatmul(8192, 8192, 8192, 2) }
  ];
}

/** What a device can reach on an operation of intensity `ai`: min(peak, ai x bandwidth), as a share of the peak, and which side limits it. */
export function attainable(dev, ai) {
  const roof = Math.min(dev.peak, ai * dev.bw);
  return { roof, share: roof / dev.peak, bound: ai * dev.bw >= dev.peak ? 'compute' : 'memory' };
}

/** The first batch at which one 4,096 x 4,096 layer (16 bits) is compute-bound. */
export function layerBreakEven(dev) {
  for (let B = 1; B < 5000; B += 1) if (aiMatmul(B, 4096, 4096, 2) * dev.bw >= dev.peak) return B;
  return null;
}

/** One decode step reads every weight once: step = max(weight bytes / bandwidth, 2 x params x B / peak). Ties count as memory-bound, as in the lesson. */
export function decodeStep(dev, model, B) {
  const memory = model.bytes / dev.bw;
  const compute = (2 * model.params * B) / dev.peak;
  const step = Math.max(memory, compute);
  return { B, memory, compute, step, total: B / step, perUser: 1 / step, bound: memory >= compute ? 'memory' : 'compute' };
}

/** The last batch for which the step is still memory-bound: the free ride ends just after it (the ridge point, scaled by the weight bytes per parameter / 2). */
export function lastMemoryBatch(dev, model) {
  return Math.floor((dev.peak * model.bytes) / (2 * model.params * dev.bw));
}

/** The lesson's decode-table batches. */
export const LESSON_BATCHES = [1, 8, 64, 256, 1024];

/** The measured sweep of lesson 03's Section 5: x[B, 8192] @ W[8192, 8192] in float16 on the laptop. `ms`, `total` (tokens/s), `perUser`, `gbs` (weight bytes / measured time) are the
 *  decode-step table; `tflops`, `roof` and `ratio` are the roofline table (TFLOP/s). Printed by one run on a shared GPU. */
export const MEASURED = [
  { B: 1, ms: 0.614, total: 1628, perUser: 1628, gbs: 219, tflops: 0.22, roof: 0.23, ratio: 0.93, bound: 'memory' },
  { B: 2, ms: 0.643, total: 3110, perUser: 1555, gbs: 209, tflops: 0.42, roof: 0.47, ratio: 0.89, bound: 'memory' },
  { B: 4, ms: 0.644, total: 6214, perUser: 1554, gbs: 209, tflops: 0.83, roof: 0.94, ratio: 0.89, bound: 'memory' },
  { B: 8, ms: 0.675, total: 11848, perUser: 1481, gbs: 199, tflops: 1.59, roof: 1.87, ratio: 0.85, bound: 'memory' },
  { B: 16, ms: 0.695, total: 23008, perUser: 1438, gbs: 193, tflops: 3.09, roof: 3.74, ratio: 0.83, bound: 'memory' },
  { B: 32, ms: 0.559, total: 57215, perUser: 1788, gbs: 240, tflops: 7.68, roof: 7.45, ratio: 1.03, bound: 'memory' },
  { B: 64, ms: 0.56, total: 114247, perUser: 1785, gbs: 240, tflops: 15.33, roof: 14.78, ratio: 1.04, bound: 'memory' },
  { B: 128, ms: 0.704, total: 181802, perUser: 1420, gbs: 191, tflops: 24.4, roof: 22.42, ratio: 1.09, bound: 'compute' },
  { B: 256, ms: 1.481, total: 172902, perUser: 675, gbs: 91, tflops: 23.21, roof: 22.42, ratio: 1.03, bound: 'compute' },
  { B: 512, ms: 2.994, total: 171021, perUser: 334, gbs: 45, tflops: 22.95, roof: 22.42, ratio: 1.02, bound: 'compute' },
  { B: 1024, ms: 6.01, total: 170376, perUser: 166, gbs: 22, tflops: 22.87, roof: 22.42, ratio: 1.02, bound: 'compute' },
  { B: 2048, ms: 12.04, total: 170106, perUser: 83, gbs: 11, tflops: 22.83, roof: 22.42, ratio: 1.02, bound: 'compute' }
];

/** Intensity of x[B, 8192] @ W[8192, 8192] in 16 bits (the lesson prints it in the same table as the measured rates). */
export const sweepIntensity = (B) => aiMatmul(B, 8192, 8192, 2);
