// Lesson 01 of the AI Agents track: Program 3's arithmetic (cost per resolved request of a workflow against an agent), written out in JavaScript so a piece can move its inputs.
// Every default is a made-up round number of the lesson, not a measurement. The workflow handles the share `cover` of requests that fit its graph; the agent tries every request;
// whatever the machine does not resolve ends with a person, who costs `human`.

export const DEFAULTS = { costW: 0.03, costA: 0.12, pW: 0.97, pA: 0.85, human: 4, cover: 0.9 };
/** The coverages of the lesson's table, in its order. */
export const COVERS = [1.0, 0.95, 0.9, 0.85, 0.8, 0.7, 0.6, 0.5];
/** What a person costs to take over, in the last block of the lesson's output. */
export const HUMANS = [0.5, 1.0, 4.0, 20.0];

/** Program 3's per_request: the machine attempt plus the share it did not resolve times the cost of a person. */
export function perRequest(cover, cost, p, handlesAll, human) {
  const inside = handlesAll ? 1.0 : cover;
  const ok = inside * p;
  return { cost: cost + (1 - ok) * human, resolved: ok };
}

/** Both designs at one coverage. `cheaper` follows the lesson: 'workflow' only when the workflow is strictly cheaper. */
export function compare(cfg, cover) {
  const workflow = perRequest(cover, cfg.costW, cfg.pW, false, cfg.human);
  const agent = perRequest(cover, cfg.costA, cfg.pA, true, cfg.human);
  return { cover, workflow, agent, cheaper: workflow.cost < agent.cost ? 'workflow' : 'agent' };
}

/** The lesson's table: one row per coverage. */
export const table = (cfg, covers = COVERS) => covers.map((c) => compare(cfg, c));

/** The coverage at which the two cost the same: (COST_W - COST_A + P_A * H) / (P_W * H). Below it the agent is cheaper. Not clamped: it can be above 1 (the agent is cheaper even at full coverage) or below 0. */
export const breakEven = (cfg, human = cfg.human) => (cfg.costW - cfg.costA + cfg.pA * human) / (cfg.pW * human);

/** What the break-even means for the sliders: where it falls and which design wins on both sides of it. */
export function verdict(cfg) {
  const x = breakEven(cfg);
  if (x >= 1) return { kind: 'agentAlways', x };
  if (x <= 0) return { kind: 'workflowAlways', x };
  return { kind: 'inside', x };
}

/** Program 3's last block: the break-even coverage for each cost of a person. */
export const byHuman = (cfg, humans = HUMANS) => humans.map((h) => ({ human: h, cover: breakEven(cfg, h) }));
