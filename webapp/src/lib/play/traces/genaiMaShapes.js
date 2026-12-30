// Lesson 14 of the Agent Orchestration track (choosing an orchestration approach): the call and level counts of seven shapes for k independent subtasks (Worked Example, computed here), Program 2's
// arithmetic on them (seconds, end-to-end success, the success each call needs for 90 percent, computed here), and Program 1's prompt-token totals (a recorded run with the cl100k_base tokenizer,
// never recomputed: the piece does not tokenise).

/** The seven shapes in the order Program 1 prints them. `calls` and `levels` are the counts of the Worked Example for k independent subtasks of one model call each. */
export const SHAPES = [
  { id: 'single', calls: (k) => k + 1, levels: (k) => k + 1 },
  { id: 'pipeline', calls: (k) => k, levels: (k) => k },
  { id: 'fanout', calls: (k) => k + 1, levels: () => 2 },
  { id: 'orchestrator', calls: (k) => k + 2, levels: () => 3 },
  { id: 'supervisor', calls: (k) => 2 * k + 1, levels: (k) => 2 * k + 1 },
  { id: 'groupchat', calls: (k) => 2 * k, levels: (k) => 2 * k },
  { id: 'swarm', calls: (k) => k, levels: (k) => k }
];

export const IDS = SHAPES.map((s) => s.id);
export const DEFAULTS = { k: 8, seconds: 2, p1: 0.99, p2: 0.95, target: 0.9 };

/** Calls and levels of one shape for k subtasks. */
export function counts(id, k) {
  const s = SHAPES.find((x) => x.id === id);
  return { calls: s.calls(k), levels: s.levels(k) };
}

/** Program 2: the time (levels times seconds per call, a setting), the chance that every call succeeds if each does with probability p (independence assumed), and the p each call needs for `target` overall. */
export function budget(id, k, { seconds = DEFAULTS.seconds, p1 = DEFAULTS.p1, p2 = DEFAULTS.p2, target = DEFAULTS.target } = {}) {
  const { calls, levels } = counts(id, k);
  return { calls, levels, seconds: levels * seconds, ok1: p1 ** calls, ok2: p2 ** calls, needed: target ** (1 / calls) };
}

/** The values of k whose prompt tokens Program 1 printed. */
export const KS = [2, 4, 8, 16, 32];

/** Program 1's prompt tokens by shape and k, a recorded run (cl100k_base tokenizer, fixed prompts of the lesson). */
export const TOKENS = {
  single: [142, 316, 856, 2704, 9472],
  pipeline: [63, 189, 633, 2289, 8673],
  fanout: [143, 255, 479, 927, 1823],
  orchestrator: [192, 322, 582, 1102, 2142],
  supervisor: [211, 523, 1531, 5083, 18331],
  groupchat: [196, 590, 1978, 7154, 27106],
  swarm: [87, 237, 729, 2481, 9057]
};

/** The recorded prompt tokens of a shape at k, or null when the lesson did not count that k. */
export function tokensAt(id, k) {
  const i = KS.indexOf(k);
  return i < 0 ? null : TOKENS[id][i];
}

/** The ratio of each total to the one before it as k doubles: 2.00 would be linear, 4.00 quadratic. */
export function ratios(id) {
  const t = TOKENS[id];
  return t.slice(1).map((x, i) => x / t[i]);
}

/** The ids of the shapes with the fewest and the most levels at k. */
export function extremes(k) {
  const l = SHAPES.map((s) => ({ id: s.id, levels: s.levels(k) }));
  const lo = Math.min(...l.map((x) => x.levels));
  const hi = Math.max(...l.map((x) => x.levels));
  return { fewest: l.filter((x) => x.levels === lo).map((x) => x.id), most: l.filter((x) => x.levels === hi).map((x) => x.id), lo, hi };
}
