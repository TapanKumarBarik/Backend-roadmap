// The ring all-reduce (lesson 09 of the GPU track): P ranks each hold P numbers, one per chunk; reduce-scatter then all-gather. The lesson's own Python (lab Step 1 and Program 2) does the
// same; the test file pastes what it printed. No DOM here.

/** The lesson's lab Step 1 start: rank r holds [r + 1] times [1, 10, 100, ...], one number per chunk. */
export const startData = (P) => Array.from({ length: P }, (_, r) => Array.from({ length: P }, (_, c) => (r + 1) * 10 ** c));

/**
 * Every state of the ring. steps[0] is the start; then P - 1 reduce-scatter steps (rank r sends chunk (r - s) mod P to rank r + 1, which adds it to its own copy); then P - 1 all-gather
 * steps (rank r sends chunk (r + 1 - s) mod P, which the receiver overwrites its copy with). Each step records the table afterwards, who sent what, and the numbers each rank has sent so far.
 */
export function ringSteps(P, data = startData(P)) {
  const grid = data.map((row) => [...row]);
  const sent = new Array(P).fill(0);
  const total = Array.from({ length: P }, (_, c) => data.reduce((s, row) => s + row[c], 0));
  const steps = [{ phase: 'start', n: 0, grid: grid.map((r) => [...r]), moves: [], sent: [...sent] }];
  for (const phase of ['reduce', 'gather']) {
    for (let s = 0; s < P - 1; s++) {
      const moves = Array.from({ length: P }, (_, r) => {
        const chunk = (((phase === 'reduce' ? r - s : r + 1 - s) % P) + P) % P;
        return { from: r, to: (r + 1) % P, chunk, value: grid[r][chunk] };
      });
      for (const mv of moves) {
        if (phase === 'reduce') grid[mv.to][mv.chunk] += mv.value;
        else grid[mv.to][mv.chunk] = mv.value;
        sent[mv.from] += 1;
      }
      steps.push({ phase, n: s + 1, grid: grid.map((r) => [...r]), moves, sent: [...sent] });
    }
  }
  return { steps, total };
}

/** Which chunk each rank owns as a finished sum after the reduce-scatter: chunk (r + 1) mod P. */
export const owner = (P) => Array.from({ length: P }, (_, r) => (r + 1) % P);

/** Numbers each rank sends: 2 (P - 1) chunks of one number each, which is 2 (P - 1) / P times its P numbers. */
export const sentPerRank = (P) => 2 * (P - 1);

/** Multiples of the vector size one rank sends: the ring's 2 (P - 1) / P and the gather-to-rank-0 scheme's P - 1 (lesson Program 2, second table). */
export const ringFactor = (P) => (2 * (P - 1)) / P;
export const rootFactor = (P) => P - 1;

/** The lesson's gradient: a 7,241,732,096-parameter model in BF16 (2 bytes each), and the A100 data-sheet link rates it quotes (June 2021 edition). */
export const PARAMS = 7_241_732_096;
export const GRAD_BYTES = PARAMS * 2;
export const LINKS = { nvlink: 600e9, pcie: 64e9 };

/** Bytes each GPU sends per all-reduce, and the time at the listed link rates (a lower bound: real transfers are slower). */
export function cost(P) {
  const bytes = ringFactor(P) * GRAD_BYTES;
  return { bytes, nvlinkMs: (bytes / LINKS.nvlink) * 1e3, pcieMs: (bytes / LINKS.pcie) * 1e3 };
}
