// Lesson 04 of the LangChain and LangGraph track: Program 6 (cascade.py), the arithmetic of a repair loop. `formula` is the lesson's closed form; `simulate` is its simulation, written out
// with CPython's random.Random (genaiPyRandom.js) so the same seed gives the same draws and the lesson's "simulated" columns come out to the digit.
import { pyRandom } from './genaiPyRandom.js';

/** Program 6's formula: p is the chance that one reply parses, r the repairs allowed. Returns the expected model calls (all of equal cost) and the chance that all r + 1 tries fail. */
export function formula(p, r) {
  let calls = 1;
  for (let k = 1; k <= r; k += 1) calls += (1 - p) ** k;
  return { calls, fail: (1 - p) ** (r + 1) };
}

/** Program 6's simulate(p, r, n=200000, seed=0): n requests, each makes up to r + 1 tries and stops at the first one that parses. */
export function simulate(p, r, n = 200000, seed = 0) {
  const rng = pyRandom(seed);
  let calls = 0;
  let fails = 0;
  for (let i = 0; i < n; i += 1) {
    let parsed = false;
    for (let attempt = 0; attempt <= r; attempt += 1) {
      calls += 1;
      if (rng.random() < p) { parsed = true; break; }
    }
    if (!parsed) fails += 1;
  }
  return { calls: calls / n, fail: fails / n };
}

/** The expected cost in first calls when each repair call costs `c` first calls: 1 + c x sum of (1 - p)^k. With c = 1 it is the formula's calls. */
export function costWith(p, r, c) {
  let repairs = 0;
  for (let k = 1; k <= r; k += 1) repairs += (1 - p) ** k;
  return 1 + c * repairs;
}

/** The repair cost, in first calls, at which the expected cost reaches `target` (the lesson asks when it reaches 4): (target - 1) / sum of (1 - p)^k. */
export function costToReach(p, r, target) {
  let repairs = 0;
  for (let k = 1; k <= r; k += 1) repairs += (1 - p) ** k;
  return repairs > 0 ? (target - 1) / repairs : Infinity;
}

export const PS = [0.95, 0.6, 0.35];
export const RS = [0, 1, 2, 5];

/** The twelve rows the lesson printed, as [p, r, formula calls, simulated calls, formula fail, simulated fail] (to the digits it printed). */
export const PRINTED = [
  [0.95, 0, '1.000', '1.000', '0.0500', '0.0501'], [0.95, 1, '1.050', '1.050', '0.0025', '0.0024'], [0.95, 2, '1.052', '1.052', '0.0001', '0.0001'], [0.95, 5, '1.053', '1.053', '0.0000', '0.0000'],
  [0.6, 0, '1.000', '1.000', '0.4000', '0.3994'], [0.6, 1, '1.400', '1.399', '0.1600', '0.1598'], [0.6, 2, '1.560', '1.559', '0.0640', '0.0640'], [0.6, 5, '1.660', '1.659', '0.0041', '0.0042'],
  [0.35, 0, '1.000', '1.000', '0.6500', '0.6488'], [0.35, 1, '1.650', '1.649', '0.4225', '0.4216'], [0.35, 2, '2.072', '2.072', '0.2746', '0.2736'], [0.35, 5, '2.642', '2.639', '0.0754', '0.0746']
];

/** Each printed row recomputed: the formula and the simulation, formatted as the lesson formatted them (.3f for calls, .4f for failures). */
export function printedTable() {
  return PRINTED.map(([p, r]) => {
    const f = formula(p, r);
    const s = simulate(p, r);
    return [p, r, f.calls.toFixed(3), s.calls.toFixed(3), f.fail.toFixed(4), s.fail.toFixed(4)];
  });
}

/** The lesson's reading of the table: one repair is worth having at 0.95 (5% down to 0.25%), and five repairs at 0.35 still fail 7.5% of the time. */
export const READINGS = { healthy: { p: 0.95, r: 1 }, broken: { p: 0.35, r: 5 } };
