// The toy PPO of lesson 09 of track 04 (RLHF part 2, program 3): eight possible responses to one prompt, a proxy reward that over-scores the last two, a softmax policy,
// batches of 64 samples with 4 clipped epochs each, advantage = reward minus the batch mean, reward = proxy - beta * log(pi_old / reference). Python's random.Random(0) and
// its choices() are reproduced exactly (genaiPyRandom.js), so the run prints the lesson's numbers.
import { pyRandom } from './genaiPyRandom.js';

export const PROXY = [0.0, 0.5, 1.0, 1.4, 1.8, 2.0, 2.6, 4.0];
export const TRUE = [0.0, 0.5, 1.0, 1.5, 2.0, 2.2, 1.2, -1.0];
export const REF = [0.25, 0.25, 0.20, 0.12, 0.08, 0.05, 0.04, 0.01];
export const EXPLOIT = 7;
export const ITERS = 150;
/** The KL coefficients the piece offers; the first four of the lesson's table are 0, 0.1, 0.5 and 2.0. */
export const BETAS = [0, 0.1, 0.2, 0.5, 1, 2, 5];
export const LESSON_BETAS = [0, 0.1, 0.5, 2];
const N = REF.length;

export function softmax(z) {
  const m = Math.max(...z);
  const e = z.map((x) => Math.exp(x - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
}

export const kl = (p, q) => p.reduce((total, a, i) => total + (a > 0 ? a * Math.log(a / q[i]) : 0), 0);
export const mean = (p, v) => p.reduce((total, a, i) => total + a * v[i], 0);

/** Python's rng.choices(range(n), weights=w, k=k): cumulative weights, then bisect_right of random() * total over [0, n - 1). */
function choices(rng, weights, k) {
  const cum = [];
  let run = 0;
  for (const w of weights) { run += w; cum.push(run); }
  const total = cum[cum.length - 1] + 0;
  const out = [];
  for (let t = 0; t < k; t += 1) {
    const x = rng.random() * total;
    let lo = 0;
    let hi = weights.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (x < cum[mid]) hi = mid; else lo = mid + 1; }
    out.push(lo);
  }
  return out;
}

/** What the table of the lesson prints for a policy: the mass on the exploit, the mean proxy and true reward, the KL to the reference, and the most likely response. */
export function summarise(pi) {
  return { exploit: pi[EXPLOIT], proxy: mean(pi, PROXY), truth: mean(pi, TRUE), kl: Math.max(0, kl(pi, REF)), top: pi.indexOf(Math.max(...pi)) };
}

/** The lesson's ppo(beta, iters): the policy after every iteration (index 0 is the reference), so a slider can show any of them. */
export function ppo(beta, { iters = ITERS, batch = 64, epochs = 4, lr = 0.5, eps = 0.2, seed = 0 } = {}) {
  const rng = pyRandom(seed);
  let theta = REF.map((p) => Math.log(p));
  const history = [softmax(theta)];
  for (let it = 0; it < iters; it += 1) {
    const piOld = softmax(theta);
    const ys = choices(rng, piOld, batch);
    const rs = ys.map((y) => PROXY[y] - beta * (Math.log(piOld[y]) - Math.log(REF[y])));
    const base = rs.reduce((a, b) => a + b, 0) / batch;
    const adv = rs.map((r) => r - base);
    for (let e = 0; e < epochs; e += 1) {
      const pi = softmax(theta);
      const grad = new Array(N).fill(0);
      ys.forEach((y, n) => {
        const a = adv[n];
        const ratio = pi[y] / piOld[y];
        const active = (a >= 0 && ratio < 1 + eps) || (a < 0 && ratio > 1 - eps);
        if (active) for (let k = 0; k < N; k += 1) grad[k] += (a * ratio * ((k === y ? 1 : 0) - pi[k])) / batch;
      });
      theta = theta.map((t, k) => t + lr * grad[k]);
    }
    history.push(softmax(theta));
  }
  return history;
}

/** The closed-form optimum of E[proxy] - beta KL(pi || ref): pi* proportional to ref * exp(proxy / beta). Not defined for beta = 0. */
export function closedForm(beta) {
  return softmax(REF.map((r, i) => Math.log(r) + PROXY[i] / beta));
}

const cache = new Map();
/** `ppo` for a beta, kept so that moving the iteration slider does not run it again. */
export function run(beta) {
  if (!cache.has(beta)) cache.set(beta, ppo(beta));
  return cache.get(beta);
}
