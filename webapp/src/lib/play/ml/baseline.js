// The maths of the baseline-decisions lab: which of the capstone checker's eight checks fail, and what the pipeline reported and cost, for every subset of six mistakes put back
// into the reference pipeline. Nothing is computed here: `MEASURED` holds what the checker said for each of the 64 runs (see baselineOutcomes.js).
import { CHECKS, MEASURED, SWITCHES } from './baselineOutcomes.js';

export { CHECKS, SWITCHES };

/** The number of a set of switched-on mistakes (bit i = SWITCHES[i]). */
export function maskOf(on) {
  return SWITCHES.reduce((m, name, i) => (on.has(name) ? m | (1 << i) : m), 0);
}

/** The measured run for a set of mistakes. */
export const outcome = (on) => MEASURED[maskOf(on)];

/** The indexes of the failing checks. */
export function failing(on) {
  const bits = outcome(on).fails;
  return CHECKS.map((_, k) => k).filter((k) => (bits >> k) & 1);
}

export const passedCount = (on) => CHECKS.length - failing(on).length;

/** How many checks one mistake fails when it is the only one. */
export const aloneFails = (name) => failing(new Set([name])).length;

/** The line the checker printed for check k in this run (empty when it passed). */
export const evidence = (on, k) => outcome(on).details[String(k)] || '';

/** The cost of the chosen threshold on future customers as a share of the cost of calling nobody. */
export function costShare(on) {
  const o = outcome(on);
  return o.cost / o.nobody;
}
