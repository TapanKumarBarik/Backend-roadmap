// Lesson 12 (reflection and self-correction), Program 1 and the cost arithmetic of its lab: when does a critique pass pay, and what do K repair attempts cost. Pure functions, no DOM.
// The simulation is Program 1's own `simulate`, with CPython's random.Random(seed) written out in genaiPyRandom.js, so seed 7 and 100,000 answers print what the lesson printed.
import { pyRandom } from './genaiPyRandom.js';

export const SEED = 7;
export const ANSWERS = 100000;

/** The change in accuracy of one critique pass: (1 - acc0) * p_fix - acc0 * p_break. */
export const delta = (acc0, pFix, pBreak) => (1 - acc0) * pFix - acc0 * pBreak;

/** The smallest p_fix with a gain: acc0 / (1 - acc0) * p_break (infinite at acc0 = 1). */
export const breakEvenFix = (acc0, pBreak) => (acc0 >= 1 ? Infinity : (acc0 / (1 - acc0)) * pBreak);

/** The formula's accuracy after the pass; a gated pass (an oracle sees the answer first) never re-opens a right answer, so p_break counts as 0. */
export const formulaAccuracy = (acc0, pFix, pBreak, gate) => acc0 + delta(acc0, pFix, gate ? 0 : pBreak);

/** Program 1's simulate(): the share right after the pass, drawing from the same random stream in the same order. */
export function simulate(acc0, pFix, pBreak, gate, seed = SEED, n = ANSWERS) {
  const rng = pyRandom(seed);
  let right = 0;
  for (let i = 0; i < n; i += 1) {
    let ok = rng.random() < acc0;
    if (ok) {
      if (!gate && rng.random() < pBreak) ok = false;
    } else if (rng.random() < pFix) ok = true;
    if (ok) right += 1;
  }
  return right / n;
}

/** Everything the piece prints for one setting. */
export function pass(acc0, pFix, pBreak, gate) {
  const need = breakEvenFix(acc0, pBreak);
  const formula = formulaAccuracy(acc0, pFix, pBreak, gate);
  const simulated = simulate(acc0, pFix, pBreak, gate);
  return { need, canPay: need <= 1, formula, simulated, change: formula - acc0, pays: formula - acc0 > 1e-12, gate };
}

/** The four settings of Program 1, in the order it prints them (the second block's rows are the first three of PRESETS with their gate flags). */
export const BREAK_EVEN_ROWS = [[0.5, 0.1], [0.8, 0.1], [0.8, 0.14], [0.955, 0.05]];
export const PRESETS = {
  blind80: { acc0: 0.8, pFix: 0.25, pBreak: 0.14, gate: false },
  blind50: { acc0: 0.5, pFix: 0.25, pBreak: 0.14, gate: false },
  gated80: { acc0: 0.8, pFix: 0.25, pBreak: 0.14, gate: true },
  lab: { acc0: 0.85, pFix: 0.7, pBreak: 0.12, gate: false }
};

/** The lab's Step 3: at most K attempts, each attempt passing with probability p, a repair costing `ratio` first calls. Returns the cost in first calls and the share still unresolved. */
export function attempts(p, K, ratio) {
  let extra = 0;
  for (let k = 1; k < K; k += 1) extra += (1 - p) ** k;
  return { cost: 1 + ratio * extra, unresolved: (1 - p) ** K };
}

/** What the lesson's real Qwen2.5-0.5B run recorded on twelve tasks: not simulated here. */
export const RECORDED = {
  tasks: 12, firstRight: 4, firstWrong: 8,
  blind: { rightToWrong: 1, wrongToRight: 0, final: 3 },
  gated: { rightToWrong: 0, fixed: 1, final: 5 }
};

/** The same twelve tasks through the formula's counts: final right = first right - broken + fixed. */
export function recordedFinal(brokenRight, fixedWrong) {
  return RECORDED.firstRight - brokenRight + fixedWrong;
}
