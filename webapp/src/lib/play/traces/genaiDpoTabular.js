// The tabular DPO of lesson 10 of track 04 (program 1): four candidate answers with a reward, a reference policy, a softmax policy trained by gradient descent on the DPO loss
// over every ordered pair (each pair weighted by how often a Bradley-Terry labeler would pick it). Written to print that program's numbers and, for other beta, the same
// program run again.

export const REWARD = [0, 1, 2, 3];
export const REF = [0.4, 0.3, 0.2, 0.1];
export const BETAS = [0.1, 0.5, 2];
export const LESSON_BETA = 0.5;
export const LR = 0.5;
export const STEPS = 2000;
/** The checkpoints the piece steps through: the lesson prints 1, 10, 100, 500 and 2000. */
export const CHECKPOINTS = [0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
export function softmax(z) {
  const m = Math.max(...z);
  const e = z.map((x) => Math.exp(x - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
}

/** The closed-form optimum of E[r] - beta KL(pi || ref) (the DPO paper's Equation 4) and its normaliser Z. */
export function optimum(beta) {
  const unnorm = REF.map((p, i) => p * Math.exp(REWARD[i] / beta));
  const Z = unnorm.reduce((a, b) => a + b, 0);
  return { pi: unnorm.map((u) => u / Z), Z };
}

/** The implicit reward beta * log(pi / ref) of each answer. */
export const implicit = (pi, beta) => pi.map((p, i) => beta * Math.log(p / REF[i]));

const PAIRS = [];
for (let i = 0; i < REWARD.length; i += 1) for (let j = 0; j < REWARD.length; j += 1) if (i !== j) PAIRS.push([i, j, sigmoid(REWARD[i] - REWARD[j])]);

/**
 * The lesson's loop, with a record after every update: `pi` is the policy after update k and `loss` is the weighted DPO loss computed at the start of update k, which is what
 * the lesson prints on its row for step k. Entry 0 is the start (the reference, with the loss of the first update).
 */
export function train(beta, steps = STEPS, lr = LR) {
  let theta = REF.map((p) => Math.log(p));
  const { pi: star } = optimum(beta);
  const distance = (pi) => Math.max(...pi.map((p, i) => Math.abs(p - star[i])));
  const records = [];
  for (let step = 1; step <= steps; step += 1) {
    const pi = softmax(theta);
    const grad = [0, 0, 0, 0];
    let total = 0;
    let wsum = 0;
    for (const [i, j, wt] of PAIRS) {
      const h = beta * (Math.log(pi[i] / REF[i]) - Math.log(pi[j] / REF[j]));
      total += wt * -Math.log(sigmoid(h));
      wsum += wt;
      const g = -beta * sigmoid(-h) * wt;
      grad[i] += g;
      grad[j] -= g;
    }
    theta = theta.map((t, k) => t - lr * (grad[k] / wsum));
    const next = softmax(theta);
    if (step === 1) records.push({ step: 0, pi: REF.slice(), loss: total / wsum, gap: distance(REF) });
    records.push({ step, pi: next, loss: total / wsum, gap: distance(next) });
  }
  return records;
}

const cache = new Map();
/** `train` for a beta, kept so that moving between checkpoints does not run it again. */
export function run(beta) {
  if (!cache.has(beta)) cache.set(beta, train(beta));
  return cache.get(beta);
}

/** The largest minus the smallest of (implicit reward - reward) over the four answers: 0 when the implicit reward is the reward up to one constant. */
export function constantSpread(pi, beta) {
  const d = implicit(pi, beta).map((r, i) => r - REWARD[i]);
  return Math.max(...d) - Math.min(...d);
}
