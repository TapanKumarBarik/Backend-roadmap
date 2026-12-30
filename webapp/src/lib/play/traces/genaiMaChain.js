// Lesson 00 of the Agent Orchestration and Multi-Agent Systems track: Program 2's arithmetic of a chain. A chain of N stages works only if every stage works (p) and every handoff keeps the information (c), so
// p^N * c^(N-1). Closed form only, pure functions, no DOM. The probabilities are the lesson's made-up round numbers, not measurements of any model; the simulation column is the lesson's own recorded run (200,000 draws).

export const DEFAULTS = { p: 0.92, c: 0.95, n: 5, single: 0.8 };
/** The lesson's third table: a check that catches a failed stage with probability v, one retry allowed. */
export const CHECKS = [0, 0.5, 0.9];
/** The stage counts and handoff qualities of the lesson's second table. */
export const NEED_STAGES = [2, 3, 5, 8];
export const NEED_HANDOFFS = [1, 0.98, 0.95, 0.9];
/** What the lesson's simulation printed for p = 0.92, c = 0.95 (seed 11, 200,000 runs per row); a recorded run, shown as it was printed. */
export const RECORDED_SIMULATION = { 1: 0.9195, 2: 0.8038, 3: 0.7034, 5: 0.5376, 8: 0.3576 };

/** Closed form: p^n * c^(n-1). */
export const chainSuccess = (p, c, n) => p ** n * c ** (n - 1);

/** The stage success each of n specialists needs so that the chain matches one agent that succeeds `single` of the time (solve p^n c^(n-1) = single), or null when even p = 1 cannot reach it. */
export function neededStage(single, c, n) {
  const need = (single / c ** (n - 1)) ** (1 / n);
  return need <= 1 ? need : null;
}

/** A stage with a check: it works first time, or fails, is caught with probability v and the retry works. */
export const stageWithCheck = (p, v) => p + (1 - p) * v * p;

/** Everything the piece shows for one setting. */
export function describe({ p, c, n, single }) {
  const chain = chainSuccess(p, c, n);
  const rows = Array.from({ length: 8 }, (_, i) => ({ n: i + 1, success: chainSuccess(p, c, i + 1) }));
  const need = NEED_STAGES.map((stages) => ({ n: stages, cells: NEED_HANDOFFS.map((handoff) => ({ c: handoff, need: neededStage(single, handoff, stages) })) }));
  const checks = CHECKS.map((v) => {
    const stage = stageWithCheck(p, v);
    return { v, stage, chain: chainSuccess(stage, c, n) };
  });
  return { chain, beatsSingle: chain > single, rows, need, checks, ceiling: c ** (n - 1) };
}
