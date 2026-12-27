// The same single-head example appears in the video, revision guide and Python download.
export function probabilities(logits) {
  const peak = Math.max(...logits);
  if (peak === -Infinity) throw new RangeError('At least one key must be visible');
  const terms = logits.map((x) => Math.exp(x - peak));
  const sum = terms.reduce((a, b) => a + b, 0);
  return terms.map((x) => x / sum);
}

export function riverAttention(key, value, scaled) {
  const raw = [0, 2 * key, 2];
  const scores = raw.map((x) => x / (scaled ? Math.sqrt(4) : 1));
  const weights = probabilities(scores);
  return { scores, weights, output: value * weights[1] };
}

export function decoderRow(future, masked) {
  return probabilities([1, 2, masked ? -Infinity : future]);
}

export function normalizePair(x, y) {
  const mean = (x + y) / 2;
  const spread = Math.sqrt(((x - mean) ** 2 + (y - mean) ** 2) / 2 + 1e-5);
  return { mean, row: [(x - mean) / spread, (y - mean) / spread] };
}

export function cacheCost(tokens, layers, heads, width = 64) {
  // Per sequence, key and value, two bytes per element. Excludes allocator overhead.
  return { bytes: tokens * layers * heads * width * 2 * 2, reads: tokens * heads * layers };
}
