// Rotary position embeddings as lesson 11 of track 02 computes them: each pair of numbers (x, y) of a query or key is turned by the angle pos x base^(-2i/d), so the score
// of a query at m and a key at n depends only on n - m. The three parts the piece shows: one 2D pair (the lesson's hand example, theta = 0.3), a full head of 128 numbers
// with the base of the Llama 3 8B config (the lesson's Step B), and the angle each pair reaches (the lesson's parts 5 and 6, and Step A).

export const HAND = { q: [1.0, 0.5], k: [0.3, -0.8], theta: 0.3 };
export const BASES = [1000, 10000, 100000, 500000, 1000000];
export const HEAD_WIDTHS = [32, 64, 128, 256];
export const TRAIN_LENGTHS = [2048, 4096, 8192, 32768];
export const TARGET_LENGTHS = [4096, 8192, 16384, 32768, 131072];

/** The query and key the lesson's Step B draws with torch.manual_seed(0) (two torch.randn(1, 1, 1, 128), q first), written to nine significant digits. The score and length printed
    there, 4.43793 and 11.76874, are reproduced from these numbers (see the tests). */
export const LLAMA_Q = [
  -1.12583983, -1.1523602, -0.250578582, -0.433878809, 0.848710358, 0.692009151, 
  -0.31601277, -2.11521935, 0.322274923, -1.26333475, 0.349983186, 0.30813393, 
  0.119841509, 1.2376579, 1.11677718, -0.247278154, -1.35265374, -1.6959312, 
  0.566650629, 0.793508351, 0.598839462, -1.55509508, -0.34136039, 1.85300612, 
  0.750189483, -0.585497558, -0.173396751, 0.183477938, 1.38936615, 1.58633423, 
  0.946298361, -0.843676746, -0.613583088, 0.0315927416, -0.492676973, 0.248414755, 
  0.439695835, 0.112411186, 0.64079237, 0.441156268, -0.102309652, 0.792443991, 
  -0.289667696, 0.0525074862, 0.522860467, 2.30220532, -1.46889389, -1.58668876, 
  -0.673089921, 0.872831225, 1.05535746, 0.17784372, -0.230335474, -0.391754389, 
  0.543294728, -0.395157546, -0.446217179, 0.7440207, 1.52097952, 3.41050267, 
  -1.53118432, -1.23413503, 1.81972528, -0.551528692, -0.56924808, 0.919971406, 
  1.11081612, 1.28987408, -1.47817397, 2.56723285, -0.473119795, 0.335550755, 
  -1.62932599, -0.549743652, -0.479834259, -0.499681532, -1.06698036, 1.11493957, 
  -0.140671432, 0.805753589, -0.0933482349, 0.687050223, -0.838315368, 0.00089182175, 
  0.84189409, -0.400034159, 1.03946197, 0.358153105, -0.246000946, 2.30251646, 
  -1.88168919, -0.0497270226, -1.04497862, -0.956500828, 0.0335318595, 0.710086584, 
  1.64586699, -1.36016893, 0.344565421, 0.519867718, -2.6133225, -1.69647443, 
  -0.228241786, 0.279955, 0.246926397, 0.0768870041, 0.338005811, 0.454401761, 
  0.456940144, -0.865371346, 0.781307936, -0.926789403, -0.218833685, -2.43506527, 
  -0.0729147568, -0.0339864083, 0.962518275, 0.349168241, -0.921461999, -0.056194786, 
  -0.622698486, -0.463722169, 1.92178237, -0.402545542, 0.123902477, 1.16478348, 
  0.92337352, 1.38729525
];
export const LLAMA_K = [
  -0.883375764, -0.418913484, -0.804826498, 0.565609634, 0.610364616, 0.46688354, 
  1.95065713, -1.06309855, -0.0773257539, 0.116398647, -0.593990803, -1.24392819, 
  -0.102092631, -1.03354836, -0.312638819, 0.245785475, -0.259641558, 0.11833705, 
  0.243959248, 1.16460061, 0.288576156, 0.386597753, -0.201063916, -0.117926985, 
  0.192199051, -0.772156894, -1.90034533, 0.130677447, -0.704293966, 0.314720958, 
  0.157392889, 0.385362715, 0.967145681, -0.991082728, 0.301605433, -0.107316926, 
  0.998456597, -0.498714775, 0.761110902, 0.618300855, 0.314048558, 0.213332996, 
  -0.120050833, 0.360459715, -0.314034998, -1.07870805, 0.240810513, -1.39622724, 
  -0.0661440492, -0.358355075, -1.5615617, -0.354643285, 1.08107257, 0.131478056, 
  1.5735383, 0.781429946, -1.07865798, -0.720909834, 1.47079265, 0.275635004, 
  0.666781068, -0.994389653, -1.18936396, -1.19594944, -0.559630096, 0.533471823, 
  0.406886607, 0.394586533, 0.171510965, 0.87604475, -0.287087411, 1.02164006, 
  -0.074394919, -1.09222364, 0.392026424, 0.594526112, 0.662274063, -1.2063024, 
  0.607439697, -0.547156811, 1.17108893, 0.097496137, 0.963374555, 0.84032321, 
  -1.25365472, 0.986836135, -0.494655043, -1.28304303, 0.955221832, 1.28357768, 
  -0.66586113, 0.565133691, 0.287703395, -0.0333747864, -1.06188846, -0.114426173, 
  -0.343335807, 1.57126486, 0.191614881, 0.379941851, -0.144757032, 0.637617826, 
  -0.281290233, -1.32987511, -0.142010793, -0.534145772, -0.523379028, 0.861504257, 
  -0.886963189, 0.838774681, 1.15289509, -1.76109815, -1.47774279, -1.75567114, 
  0.0761660933, -1.07860339, 1.44034219, -0.110594191, 0.576860249, -0.16917409, 
  -0.0640248731, 1.03842556, 0.906823516, -0.475513846, -0.870743573, 0.144742891, 
  1.90285647, 0.39039579
];

export const LLAMA = { name: 'Llama 3 8B', head: 128, base: 500000, context: 8192 };

export const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export const norm = (v) => Math.sqrt(dot(v, v));

/** One pair turned by an angle (radians), counter-clockwise. */
export const rotate = (v, angle) => [v[0] * Math.cos(angle) - v[1] * Math.sin(angle), v[0] * Math.sin(angle) + v[1] * Math.cos(angle)];

/** The 2D example of the lesson: the query turned to position m, the key to position n, both by position x theta. The score, and the score from the offset alone. */
export function pairScore(m, n, { q = HAND.q, k = HAND.k, theta = HAND.theta } = {}) {
  const rq = rotate(q, m * theta);
  const rk = rotate(k, n * theta);
  const fromOffset = dot(q, rotate(k, (n - m) * theta));
  return { rq, rk, score: dot(rq, rk), fromOffset, offset: n - m, normQ: norm(q), normRq: norm(rq), normK: norm(k), normRk: norm(rk), angleQ: m * theta, angleK: n * theta, angleBetween: (n - m) * theta };
}

/** Pairs (2i, 2i + 1) turned by pos x base^(-2i/d): the formula of the lesson (the 'interleaved' layout). */
export function ropeInterleaved(vec, pos, base) {
  const out = [];
  for (let i = 0; i < vec.length / 2; i += 1) {
    const angle = pos * base ** ((-2 * i) / vec.length);
    const [x, y] = [vec[2 * i], vec[2 * i + 1]];
    out.push(x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle));
  }
  return out;
}

/** Pairs (i, i + d/2): the layout the Llama implementation uses (its rotate_half splits the vector into two halves). */
export function ropeHalves(vec, pos, base) {
  const d = vec.length;
  const out = new Array(d).fill(0);
  for (let i = 0; i < d / 2; i += 1) {
    const angle = pos * base ** ((-2 * i) / d);
    const [x, y] = [vec[i], vec[i + d / 2]];
    out[i] = x * Math.cos(angle) - y * Math.sin(angle);
    out[i + d / 2] = x * Math.sin(angle) + y * Math.cos(angle);
  }
  return out;
}

/** The lesson's pair_up: coordinates (i, i + d/2) put next to each other. */
export const pairUp = (v) => Array.from({ length: v.length }, (_, j) => (j % 2 === 0 ? v[j / 2] : v[(j - 1) / 2 + v.length / 2]));

/** The score of the lesson's query and key (or any pair of vectors) rotated to m and n, in a layout: 'halves' (the library) or 'interleaved' (the formula on the vectors as they are). */
export function headScore(m, n, layout = 'halves', base = LLAMA.base, q = LLAMA_Q, k = LLAMA_K) {
  const rot = layout === 'halves' ? ropeHalves : ropeInterleaved;
  const rq = rot(q, m, base);
  const rk = rot(k, n, base);
  return { score: dot(rq, rk), normRq: norm(rq), normQ: norm(q), offset: n - m };
}

/** The interleaved formula after the coordinates (i, i + d/2) were put next to each other: it agrees with the library, which is the lesson's last line of Step B. */
export const headScorePaired = (m, n, base = LLAMA.base) => dot(ropeInterleaved(pairUp(LLAMA_Q), m, base), ropeInterleaved(pairUp(LLAMA_K), n, base));

export const speed = (i, d, base) => base ** ((-2 * i) / d);
export const wavelength = (i, d, base) => 2 * Math.PI * base ** ((2 * i) / d);

/** How many of the d/2 pairs turn through a full 2 pi within `length` positions (the lesson's parts 5 and Step A), and the longest wavelength. */
export function fullTurns(d, base, length) {
  const pairs = d / 2;
  let done = 0;
  for (let i = 0; i < pairs; i += 1) if (length * speed(i, d, base) >= 2 * Math.PI) done += 1;
  return { done, pairs, longest: wavelength(pairs - 1, d, base) };
}

/** The pairs the lesson's part 6 prints (0, 16, 32, 48, 63 at d = 128), as far as the head has them. */
export const sampleRows = (d) => {
  const pairs = d / 2;
  return [...new Set([0, 0.25, 0.5, 0.75].map((f) => Math.round(f * pairs)).concat(pairs - 1))];
};

/** The largest angle each pair reaches: over the training length, at the target length as it is, with positions divided by target / train, and with the base doubled (lesson Step 4). */
export function angleRows(d, base, train, target, pairs = sampleRows(d)) {
  const scale = Math.max(1, target / train);
  return pairs.map((i) => {
    const w = speed(i, d, base);
    const seen = (train - 1) * w;
    const asIs = (target - 1) * w;
    const scaled = ((target - 1) / scale) * w;
    const doubled = (target - 1) * speed(i, d, 2 * base);
    return { pair: i, speed: w, wavelength: wavelength(i, d, base), seen, asIs, scaled, doubled, beyond: asIs > seen * (1 + 1e-9) };
  });
}

/** The lesson's part 2: one query and one key of width 8 (random.seed(2), q then k), scored after RoPE and after adding sinusoidal vectors (lesson 10) at positions m and n. */
export const HEAD8 = {
  q: [2.338166736175902, -0.6628539080668208, 0.394859621231163, 0.14652144723938165, 0.8351485796673621, -1.4021097884728553, -0.41477790514903395, -0.7514601527127819],
  k: [-1.0746327428812226, -0.8438288140833818, -0.5124543820595373, -0.28679378157528723, -0.9067038852377295, 0.42201196552540204, -0.5475100896942942, -3.1978061868959]
};

const sinusoidal = (pos, d) => Array.from({ length: d }, (_, j) => {
  const angle = pos / 10000 ** ((2 * Math.floor(j / 2)) / d);
  return j % 2 === 0 ? Math.sin(angle) : Math.cos(angle);
});

export function compareWithAdded(m, n) {
  const { q, k } = HEAD8;
  const rope = dot(ropeInterleaved(q, m, 10000), ropeInterleaved(k, n, 10000));
  const added = dot(q.map((x, j) => x + sinusoidal(m, 8)[j]), k.map((x, j) => x + sinusoidal(n, 8)[j]));
  return { rope, added };
}
