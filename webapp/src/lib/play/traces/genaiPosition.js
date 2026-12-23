// Self-attention on a few words with and without a position signal, as lesson 09 of the Transformer architecture track does it (its Section 4 program and lab Steps 2 and 3).
// The word vectors, the position table and the three weight matrices are the ones that program draws with random.seed(3): the 3-word set is Section 4, the 4-word set is lab
// Step 2 (its position table has only 3 rows) and the 5-word set is lab Step 3. They are pasted here so the page runs the same arithmetic; there is no trained model.

const D = 4;

export const SETS = /** @type {Record<string, { words: string[], vec: number[][], pos: number[][], wq: number[][], wk: number[][], wv: number[][] }>} */ (
{
  three: {
    words: ["dog", "bites", "man"],
    vec: [[0.09470803828730423, 1.2500243810835503, -0.931378367720707, 0.9923772805192401], [-0.25915453769343405, -0.26151098398117395, 1.8997252784647571, 0.1575370716337192], [-0.042924253792244314, 0.7294984864356091, 1.1268539623838552, -0.030843275034930208]],
    pos: [[0.5879937451803643, -0.9737243574656976, -0.3667904699805292, -0.4381250344027819], [-1.3322831645911484, -1.5085141271610725, -1.6269127299570283, -0.23865285544380352], [-0.17242544785211128, -0.3203377073792124, 0.06912764471505721, -1.3355855015706948]],
    wq: [[-0.039732515647677005, 0.1190492523817042, 0.3755212034467608, -0.4231113226332739], [-0.19993540348777963, -1.0075888279595209, -0.2518247819410009, -1.098345510818492], [-0.709693010446066, 0.5507557461778049, -1.100814479721366, 0.39928088163855713], [0.16394832596354658, -0.156169549764181, 0.22967171888527585, 0.26373064702059457]],
    wk: [[0.5227106561486987, -0.1151850818016792, -0.29610992046563583, -0.30230766391145186], [-0.4932208010777745, -0.022461498745245688, -0.39287927307869563, 0.5342972488834075], [-0.9347118119158698, -0.546872350895137, -0.47658716733892115, -1.0464317605275013], [0.9511393086926453, -1.2041695943329906, -0.14164442577052822, -0.2626061228705942]],
    wv: [[0.827959953354823, -0.9927082246191686, 0.5359166741899949, -0.3657070444055401], [-0.07761234034894343, -0.3354847445380977, 0.3202376085908391, -0.5688209377607224], [-0.039449249601186, 0.1767076334632681, 0.9201290820388363, -1.202639259212682], [0.7625617990525042, 0.47403478926999015, -0.24179407482032333, 0.15246479336908858]]
  },
  four: {
    words: ["dog", "bites", "man", "today"],
    vec: [[0.09470803828730423, 1.2500243810835503, -0.931378367720707, 0.9923772805192401], [-0.25915453769343405, -0.26151098398117395, 1.8997252784647571, 0.1575370716337192], [-0.042924253792244314, 0.7294984864356091, 1.1268539623838552, -0.030843275034930208], [0.5879937451803643, -0.9737243574656976, -0.3667904699805292, -0.4381250344027819]],
    pos: [[-1.3322831645911484, -1.5085141271610725, -1.6269127299570283, -0.23865285544380352], [-0.17242544785211128, -0.3203377073792124, 0.06912764471505721, -1.3355855015706948], [-0.07946503129535401, 0.2380985047634084, 0.7510424068935216, -0.8462226452665478]],
    wq: [[-0.19993540348777963, -1.0075888279595209, -0.2518247819410009, -1.098345510818492], [-0.709693010446066, 0.5507557461778049, -1.100814479721366, 0.39928088163855713], [0.16394832596354658, -0.156169549764181, 0.22967171888527585, 0.26373064702059457], [0.5227106561486987, -0.1151850818016792, -0.29610992046563583, -0.30230766391145186]],
    wk: [[-0.4932208010777745, -0.022461498745245688, -0.39287927307869563, 0.5342972488834075], [-0.9347118119158698, -0.546872350895137, -0.47658716733892115, -1.0464317605275013], [0.9511393086926453, -1.2041695943329906, -0.14164442577052822, -0.2626061228705942], [0.827959953354823, -0.9927082246191686, 0.5359166741899949, -0.3657070444055401]],
    wv: [[-0.07761234034894343, -0.3354847445380977, 0.3202376085908391, -0.5688209377607224], [-0.039449249601186, 0.1767076334632681, 0.9201290820388363, -1.202639259212682], [0.7625617990525042, 0.47403478926999015, -0.24179407482032333, 0.15246479336908858], [-0.23300177524452956, 0.8233642567644269, 0.10479520231770431, -0.10777783990946828]]
  },
  five: {
    words: ["dog", "bites", "man", "today", "loudly"],
    vec: [
      [0.09470803828730423, 1.2500243810835503, -0.931378367720707, 0.9923772805192401],
      [-0.25915453769343405, -0.26151098398117395, 1.8997252784647571, 0.1575370716337192],
      [-0.042924253792244314, 0.7294984864356091, 1.1268539623838552, -0.030843275034930208],
      [0.5879937451803643, -0.9737243574656976, -0.3667904699805292, -0.4381250344027819],
      [-1.3322831645911484, -1.5085141271610725, -1.6269127299570283, -0.23865285544380352]
    ],
    pos: [
      [-0.17242544785211128, -0.3203377073792124, 0.06912764471505721, -1.3355855015706948],
      [-0.07946503129535401, 0.2380985047634084, 0.7510424068935216, -0.8462226452665478],
      [-0.39987080697555927, -2.0151776559190417, -0.5036495638820018, -2.196691021636984],
      [-1.419386020892132, 1.1015114923556097, -2.201628959442732, 0.7985617632771143],
      [0.32789665192709316, -0.312339099528362, 0.4593434377705517, 0.5274612940411891]
    ],
    wq: [[0.5227106561486987, -0.1151850818016792, -0.29610992046563583, -0.30230766391145186], [-0.4932208010777745, -0.022461498745245688, -0.39287927307869563, 0.5342972488834075], [-0.9347118119158698, -0.546872350895137, -0.47658716733892115, -1.0464317605275013], [0.9511393086926453, -1.2041695943329906, -0.14164442577052822, -0.2626061228705942]],
    wk: [[0.827959953354823, -0.9927082246191686, 0.5359166741899949, -0.3657070444055401], [-0.07761234034894343, -0.3354847445380977, 0.3202376085908391, -0.5688209377607224], [-0.039449249601186, 0.1767076334632681, 0.9201290820388363, -1.202639259212682], [0.7625617990525042, 0.47403478926999015, -0.24179407482032333, 0.15246479336908858]],
    wv: [[-0.23300177524452956, 0.8233642567644269, 0.10479520231770431, -0.10777783990946828], [-0.11403096587536246, -0.09993809545556964, -0.08830918637193755, -0.4394915558515755], [1.0291695927786566, -0.9554964543191028, -1.802876260715333, -0.06142468967779839], [-0.07328240116344101, 0.1862171919135455, -0.1022528293337782, -0.07405845101764157]]
  }
}
);

export const SET_KEYS = ['three', 'four', 'five'];
export const MODES = ['bare', 'causal', 'distance', 'signed', 'positions'];
const BIAS = 0.5; // the lesson's distance penalty

const matmul = (a, b) => a.map((row) => b[0].map((_, c) => row.reduce((s, v, k) => s + v * b[k][c], 0)));

/**
 * One attention layer over `sentence` (an array of words of the set), as the lesson's `attention` function writes it. `mode` is one of MODES:
 * bare (nothing), causal (a word reads only itself and the words before it), distance (a penalty 0.5 x |i - j| on the score), signed (0.5 x (i - j)) or positions (a
 * position vector added to each word first). Returns the output row of every position, or `{ error }` when the position table has fewer rows than there are words.
 *
 * @returns {{ rows: number[][] } | { error: string }}
 */
export function attend(setKey, sentence, mode) {
  const set = SETS[setKey];
  let x = sentence.map((w) => set.vec[set.words.indexOf(w)].slice());
  if (mode === 'positions') {
    if (sentence.length > set.pos.length) return { error: `the position table has ${set.pos.length} rows and the sentence has ${sentence.length} words` };
    x = x.map((row, i) => row.map((v, c) => v + set.pos[i][c]));
  }
  const q = matmul(x, set.wq);
  const k = matmul(x, set.wk);
  const v = matmul(x, set.wv);
  const rows = q.map((qi, i) => {
    const scores = k.map((kj, j) => {
      let s = qi.reduce((t, a, c) => t + a * kj[c], 0) / Math.sqrt(D);
      if (mode === 'distance') s -= BIAS * Math.abs(i - j);
      if (mode === 'signed') s -= BIAS * (i - j);
      return mode === 'causal' && j > i ? -Infinity : s;
    });
    const top = Math.max(...scores);
    const e = scores.map((t) => Math.exp(t - top));
    const total = e.reduce((a, b) => a + b, 0);
    return Array.from({ length: D }, (_, c) => e.reduce((s, t, j) => s + (t / total) * v[j][c], 0));
  });
  return { rows };
}

/** The mean of the output rows: the "sentence vector" a classifier would pool. */
export const pool = (rows) => Array.from({ length: D }, (_, c) => rows.reduce((s, r) => s + r[c], 0) / rows.length);
const gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const key = (v) => v.map((t) => String(Math.round(t * 1e6) / 1e6 + 0)).join(',');

/** The k-th (from 0) ordering of the numbers 0 to n-1 in the order Python's itertools.permutations lists them. */
export function permutationAt(n, k) {
  const pool_ = Array.from({ length: n }, (_, i) => i);
  const out = [];
  let rest = k;
  for (let size = n; size > 0; size -= 1) {
    let f = 1;
    for (let i = 2; i < size; i += 1) f *= i;
    const at = Math.floor(rest / f);
    out.push(pool_.splice(at, 1)[0]);
    rest %= f;
  }
  return out;
}

export const factorial = (n) => (n <= 1 ? 1 : n * factorial(n - 1));

/** The words of ordering number `k` (from 0) of the set. */
export const orderingWords = (setKey, k) => permutationAt(SETS[setKey].words.length, k).map((i) => SETS[setKey].words[i]);

/**
 * The layer run on the set's words in their written order and in ordering `k`, and the comparison the lesson makes: does each word get the same output vector wherever it
 * stands? `wordGaps[w]` is the largest difference between its output in the two orderings; `pooledGap` the same for the mean of the rows.
 */
export function compare(setKey, k, mode) {
  const set = SETS[setKey];
  const original = attend(setKey, set.words, mode);
  const sentence = orderingWords(setKey, k);
  const shuffled = attend(setKey, sentence, mode);
  if ('error' in original || 'error' in shuffled) return { error: 'error' in original ? original.error : /** @type {{ error: string }} */ (shuffled).error };
  const rows = sentence.map((word, at) => {
    const was = set.words.indexOf(word);
    return { word, was, at, before: original.rows[was], after: shuffled.rows[at], gap: gap(shuffled.rows[at], original.rows[was]) };
  });
  const wordGap = Math.max(...rows.map((r) => r.gap));
  const pooledGap = gap(pool(shuffled.rows), pool(original.rows));
  return { sentence, rows, wordGap, pooledGap, same: wordGap < 1e-9, pooledSame: pooledGap < 1e-9 };
}

/** How many of the n! orderings of the set's words give a different mean-pooled vector (rounded to 6 places, as the lesson's `pooled` does). null when the mode cannot run. */
export function countDistinct(setKey, mode) {
  const n = SETS[setKey].words.length;
  const total = factorial(n);
  const seen = new Set();
  for (let k = 0; k < total; k += 1) {
    const out = attend(setKey, orderingWords(setKey, k), mode);
    if ('error' in out) return { error: out.error, total };
    seen.add(key(pool(out.rows)));
  }
  return { distinct: seen.size, total };
}
