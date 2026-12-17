/** A rate p estimated from k successes in n trials: the likelihood p^k (1-p)^(n-k), a Beta prior worth `strength` imaginary trials with
 *  mean `mean`, and the posterior. The prior is Beta(1 + strength*mean, 1 + strength*(1-mean)), so strength 0 is flat and the MAP equals the MLE. */
export const PRESETS = {
  cold: { n: 4, k: 4 },
  warm: { n: 19, k: 3 },
  all: { n: 23, k: 7 }
};

export const GRID = 200;

export function prior(strength, mean) {
  return { a: 1 + strength * mean, b: 1 + strength * (1 - mean) };
}

export const mle = (n, k) => (n === 0 ? null : k / n);

/** Posterior mode (the MAP estimate). */
export function map(n, k, strength, mean) {
  const { a, b } = prior(strength, mean);
  return (k + a - 1) / (n + a + b - 2 || 1);
}

/** Posterior mean. */
export function postMean(n, k, strength, mean) {
  const { a, b } = prior(strength, mean);
  return (k + a) / (n + a + b);
}

/** Three curves over p = 0..1 (GRID + 1 points), each scaled so its peak is 1. */
export function curves(n, k, strength, mean) {
  const { a, b } = prior(strength, mean);
  const ps = Array.from({ length: GRID + 1 }, (_, i) => i / GRID);
  const logs = (alpha, beta) => ps.map((p) => {
    const e = 1e-9;
    const q = Math.min(1 - e, Math.max(e, p));
    return alpha * Math.log(q) + beta * Math.log(1 - q);
  });
  const scale = (lg) => {
    const top = Math.max(...lg);
    return lg.map((v) => Math.exp(v - top));
  };
  return {
    ps,
    likelihood: scale(logs(k, n - k)),
    prior: scale(logs(a - 1, b - 1)),
    posterior: scale(logs(k + a - 1, n - k + b - 1))
  };
}
