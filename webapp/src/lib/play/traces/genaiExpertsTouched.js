// The experiment of lesson 14 of the landmark-models track (Mixtral and MoE in practice), lab Step 1: every token of a decoding step picks `topK` of `experts` experts independently
// and equally often; how many distinct experts does a batch of tokens need in one layer, and how many bytes of expert weights is that per step for Mixtral's real expert size?
// `lessonSequence()` repeats the lesson's program step for step with CPython's own random numbers (random.Random(0), random.sample, one stream through the batches 1, 2, 4, 8, 16, 64
// with 2000 trials each), so it prints the lesson's numbers; any other batch, expert count or k runs the same experiment on a fresh stream.
import { pyRandom } from './genaiPyRandom.js';

export const BATCHES = [1, 2, 4, 8, 16, 64];
export const TRIALS = 2000;
export const LAYERS = 32;
export const EXPERT_BYTES = 3 * 4096 * 14336 * 2; // one Mixtral expert in bf16, 352,321,536 bytes
export const EXPERT_CHOICES = [4, 8, 16, 64];
export const TOPK_CHOICES = [1, 2, 4];
export const MAX_BATCH = 64;

/** CPython's random.sample(range(n), k) on top of the Mersenne Twister: getrandbits through _randbelow, the pool method for small n and the set method otherwise. */
export function makeSampler(rng) {
  const getrandbits = (k) => rng.uint32() >>> (32 - k);
  const randbelow = (n) => {
    const k = 32 - Math.clz32(n); // n.bit_length()
    let r = getrandbits(k);
    while (r >= n) r = getrandbits(k);
    return r;
  };
  return function sample(n, k) {
    let setsize = 21;
    if (k > 5) setsize += 4 ** Math.ceil(Math.log(k * 3) / Math.log(4));
    const result = new Array(k);
    if (n <= setsize) {
      const pool = Array.from({ length: n }, (_, i) => i);
      for (let i = 0; i < k; i += 1) {
        const j = randbelow(n - i);
        result[i] = pool[j];
        pool[j] = pool[n - i - 1];
      }
    } else {
      const selected = new Set();
      for (let i = 0; i < k; i += 1) {
        let j = randbelow(n);
        while (selected.has(j)) j = randbelow(n);
        selected.add(j);
        result[i] = j;
      }
    }
    return result;
  };
}

/** The expected number of distinct experts a batch needs: E * (1 - ((E - k) / E) ** B). */
export function formula(experts, topK, batch) {
  return experts * (1 - ((experts - topK) / experts) ** batch);
}

/** Expert weights read in one step, in decimal GB: layers x experts touched per layer x one expert's bytes. */
export function readGb(touched, layers = LAYERS) {
  return layers * touched * EXPERT_BYTES / 1e9;
}

function average(sample, experts, topK, batch, trials) {
  let seen = 0;
  for (let t = 0; t < trials; t += 1) {
    const used = new Set();
    for (let b = 0; b < batch; b += 1) for (const e of sample(experts, topK)) used.add(e);
    seen += used.size;
  }
  return seen / trials;
}

function row(experts, topK, batch, avg) {
  const touched = avg;
  const gb = readGb(touched);
  return { batch, avg, formula: formula(experts, topK, batch), gb, share: touched / experts, perToken: gb / batch };
}

const cache = new Map();
/** The lesson's table: one stream (random.Random(seed)) through the batches 1, 2, 4, 8, 16, 64. With seed 0 and 8 experts at top-2 or top-1 these are the numbers the lesson prints. */
export function lessonSequence(experts = 8, topK = 2, seed = 0) {
  const key = `${experts}/${topK}/${seed}`;
  if (cache.has(key)) return cache.get(key);
  const sample = makeSampler(pyRandom(seed));
  const rows = BATCHES.map((batch) => row(experts, topK, batch, average(sample, experts, topK, batch, TRIALS)));
  const result = {
    experts, topK, seed, rows,
    allGb: readGb(experts), topKGb: readGb(topK),
    fromLesson: seed === 0 && experts === 8 && (topK === 2 || topK === 1)
  };
  cache.set(key, result);
  return result;
}

/** One batch size that is not in the lesson's table: the same experiment, on a stream of its own. */
export function oneBatch(experts, topK, batch, seed = 0) {
  const sample = makeSampler(pyRandom(seed * 1000 + batch));
  return row(experts, topK, batch, average(sample, experts, topK, batch, TRIALS));
}

/** The numbers for a batch: the lesson's own row when the batch is one of the table's and the stream is the lesson's, otherwise a fresh run (the formula is exact either way). */
export function atBatch(experts, topK, batch, seed = 0) {
  const seq = lessonSequence(experts, topK, seed);
  const hit = seq.rows.find((r) => r.batch === batch);
  return { ...(hit || oneBatch(experts, topK, batch, seed)), inTable: Boolean(hit), fromLesson: Boolean(hit) && seq.fromLesson };
}

/** True when `lessonSequence` has already been computed for these settings, so a widget can draw at once instead of showing a "computing" line for a moment. */
export function isReady(experts, topK, seed = 0) {
  return cache.has(`${experts}/${topK}/${seed}`);
}
