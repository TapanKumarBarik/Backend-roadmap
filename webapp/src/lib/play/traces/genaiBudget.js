// The compute-budget split of lesson 04 of track 04 (Compute Budgets and Chinchilla Optimality): training costs C = 6 N D, so a budget C and a model size N fix the tokens
// D = C / (6 N). This file is the lesson's own arithmetic: the fitted loss of Hoffmann et al. (Equation 10), the four rules of Program 1 (Kaplan's Table 6, a log-log
// interpolation of Chinchilla's Table 3, the closed-form minimum of the fitted loss with the constants as printed, and D = 20 N), and the serving column of the worked example.

export const FIT = { E: 1.69, A: 406.4, B: 410.7, alpha: 0.34, beta: 0.28 };
export const PF_DAY = 8.64e19;
export const SERVED_TOKENS = 1e12;

/** Hoffmann et al. (2022), Equation 10: L(N, D) = E + A / N^alpha + B / D^beta (fitted on their data and tokenizer, 70M to 16B parameters, 5B to 500B tokens). */
export const loss = (n, d) => FIT.E + FIT.A / n ** FIT.alpha + FIT.B / d ** FIT.beta;

/** Hoffmann et al., Table 3 (Approach 1): parameters, FLOPs and training tokens at the compute-optimal point. */
export const TABLE3 = [[400e6, 1.92e19, 8.0e9], [1e9, 1.21e20, 20.2e9], [10e9, 1.23e22, 205.1e9], [67e9, 5.76e23, 1.5e12], [175e9, 3.85e24, 3.7e12], [280e9, 9.90e24, 5.9e12], [520e9, 3.43e25, 11.0e12], [1e12, 1.27e26, 21.2e12], [10e12, 1.30e28, 216.2e12]];

export const tokensFor = (c, n) => c / (6 * n);

function interpolateTable3(c) {
  const pts = TABLE3.map(([n, cc, d]) => [Math.log(cc), Math.log(n), Math.log(d)]);
  const lc = Math.log(c);
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const [c0, n0, d0] = pts[i];
    const [c1, n1, d1] = pts[i + 1];
    if ((c0 <= lc && lc <= c1) || (lc < pts[0][0] && c0 === pts[0][0]) || (lc > pts[pts.length - 1][0] && c1 === pts[pts.length - 1][0])) {
      const w = (lc - c0) / (c1 - c0);
      return [Math.exp(n0 + w * (n1 - n0)), Math.exp(d0 + w * (d1 - d0))];
    }
  }
  return null;
}

/** The four rules of Program 1, each from a budget to [N, D]. */
export const RULES = {
  kaplan: (c) => { const cm = c / PF_DAY; return [1.3e9 * cm ** 0.73, 2e10 * cm ** 0.27]; },
  table3: interpolateTable3,
  parametric: (c) => {
    const { A, B, alpha, beta } = FIT;
    const g = ((alpha * A) / (beta * B)) ** (1 / (alpha + beta));
    const n = g * (c / 6) ** (beta / (alpha + beta));
    return [n, c / 6 / n];
  },
  twenty: (c) => { const n = Math.sqrt(c / 120); return [n, 20 * n]; }
};
export const RULE_KEYS = ['kaplan', 'table3', 'parametric', 'twenty'];

/** The budgets of Program 1: the paper's head-to-head, GPT-3's, Gopher's and Llama 3 405B's. */
export const BUDGETS = { head: 1e21, gpt3: 6 * 174.6e9 * 300e9, gopher: 5.76e23, llama3: 3.8e25, lesson: 1e22 };
export const LIMITS = { minExp: 18, maxExp: 26 };

/** One split of a budget: the tokens it leaves, the ratio, the predicted loss and the FLOPs to serve 1e12 tokens (two per parameter per token). */
export function split(c, n) {
  const d = tokensFor(c, n);
  return { n, d, ratio: d / n, loss: loss(n, d), serve: 2 * n * SERVED_TOKENS };
}

/** What each rule recommends for the budget, with the loss the fitted formula predicts for it. */
export function rules(c) {
  return RULE_KEYS.map((key) => { const [n, d] = RULES[key](c); return { key, n, d, ratio: d / n, loss: loss(n, d), serve: 2 * n * SERVED_TOKENS }; });
}

/** The loss along the budget for model sizes from 10^lo to 10^hi (parameters), `steps` points, log spaced. */
export function curve(c, lo, hi, steps = 60) {
  return Array.from({ length: steps + 1 }, (_, i) => { const n = 10 ** (lo + ((hi - lo) * i) / steps); return { n, loss: loss(n, tokensFor(c, n)) }; });
}

/** The scan of Program 2: sizes 70B * 2^(k/2) for k from -6 to 6 at a budget. */
export function scan(c, centre = 70e9) {
  return Array.from({ length: 13 }, (_, i) => { const n = centre * 2 ** ((i - 6) / 2); return split(c, n); });
}

/** The lowest-loss size of a budget on the fitted formula: the closed form of the "parametric" rule is its exact minimum. */
export const best = (c) => split(c, RULES.parametric(c)[0]);

/** How a typed or slid model size is kept: between 10 million and 100 trillion parameters, and no more than the budget can pay for one token each (6 N <= C). */
export const clampSize = (n, c) => Math.min(c / 6, Math.min(1e14, Math.max(1e7, n)));
