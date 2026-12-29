// Lesson 05 of the LangChain and LangGraph track: Program 2 (stream.py), where a stream stops. The scripted model emits 10 words, one every 50 ms; what the caller of `.stream()` has
// received at a moment depends on the step after the parser. The schedule here is the ideal one the lesson's diagram describes (no process overhead); the lesson's measured timings are kept
// beside it as a recorded run, never recomputed.

export const WORDS = 10;
export const GAP_MS = 50;
export const END_MS = WORDS * GAP_MS;

/** The model's word k (0-based), as the scripted model writes it: "w0 ", "w1 ", ... */
export const word = (k) => `w${k} `;

/**
 * The four chains of Program 2. `kind` says how a step after the parser treats its input: `pass` forwards each chunk as it arrives, `buffer` collects the whole input first and then emits.
 * `chunks` is the number of chunks the caller received in the lesson's run; `recorded` is that run's first-chunk and total times in ms (this machine, 2026-12-28).
 */
export const VARIANTS = [
  { id: 'parser', step: 'none', kind: 'pass', upper: false, chunks: 11, recorded: { first: 66, total: 521 } },
  { id: 'lambda', step: 'RunnableLambda(func)', kind: 'buffer', one: true, upper: true, chunks: 1, recorded: { first: 506, total: 507 } },
  { id: 'generator', step: 'RunnableGenerator(generator)', kind: 'pass', upper: true, chunks: 11, recorded: { first: 51, total: 506 } },
  { id: 'genfunc', step: 'RunnableLambda(gen function)', kind: 'buffer', one: false, upper: true, chunks: 10, recorded: { first: 507, total: 507 } }
];

/** Every chunk the caller receives, in order: { t (ms, ideal), text }. Streaming chains also pass on the empty closing chunk when the model ends; a buffering step emits only after the whole input. */
export function schedule(variant) {
  const v = typeof variant === 'string' ? VARIANTS.find((x) => x.id === variant) : variant;
  const cased = (s) => (v.upper ? s.toUpperCase() : s);
  const words = Array.from({ length: WORDS }, (_, k) => word(k));
  if (v.kind === 'pass') return [...words.map((w, k) => ({ t: (k + 1) * GAP_MS, text: cased(w) })), { t: END_MS, text: '' }];
  if (v.one) return [{ t: END_MS, text: cased(words.join('')) }];
  return words.map((w) => ({ t: END_MS, text: cased(w) }));
}

/** The chunks received by time t (ms). */
export const received = (variant, t) => schedule(variant).filter((c) => c.t <= t);

/** The text the reader of the caller's stream can show at time t. */
export const shown = (variant, t) => received(variant, t).map((c) => c.text).join('');

/** The time of the first chunk, in the ideal schedule. */
export const firstAt = (variant) => schedule(variant)[0].t;

/** The step-through: step i is the moment 50 x i ms, i = 0..10 (0 = the call starts, 10 = the model has emitted its last word). */
export const STEPS = WORDS;
export const timeOf = (step) => step * GAP_MS;

/** Words the model itself has emitted by time t. */
export const emitted = (t) => Math.min(WORDS, Math.floor(t / GAP_MS));
