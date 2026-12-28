// Lesson 16 (cost and latency control in agents), Program 3: what breaks a prompt-prefix cache. The lesson's stand-in provider cache reuses the part of the previous prompt that is identical
// from the first token, and only when that shared part is at least MIN_PREFIX tokens. Pure functions, no DOM.
// RECORDED from the lesson's run: for each of the twelve calls of each of the four ways to assemble the prompt, the tokens sent (tiktoken, cl100k_base, a stand-in tokenizer: a piece cannot ship
// one) and how many leading tokens the prompt shares with the call before it. The bookkeeping that turns those into cached tokens and cost is computed live, with the lesson's made-up prices.

export const DEFAULTS = { minPrefix: 1024, read: 0.1, write: 1.25 };
export const PRICE_IN = 1.0e-6; // the lesson's made-up price per input token, in the lesson's own units

export const VARIANTS = ['stable', 'stampFirst', 'tools', 'stampLast'];

// [tokens sent, leading tokens shared with the previous call] for steps 1 to 12
export const RECORDED = {
  stable: [[603, 0], [849, 603], [1173, 849], [1341, 1173], [1587, 1341], [1911, 1587], [2079, 1911], [2325, 2079], [2649, 2325], [2817, 2649], [3063, 2817], [3387, 3063]],
  stampFirst: [[625, 0], [871, 13], [1195, 13], [1363, 13], [1609, 13], [1933, 13], [2101, 13], [2347, 13], [2671, 13], [2839, 13], [3085, 13], [3409, 13]],
  tools: [[603, 0], [849, 356], [1173, 356], [1341, 397], [1587, 356], [1911, 397], [2079, 397], [2325, 356], [2649, 356], [2817, 356], [3063, 356], [3387, 356]],
  stampLast: [[626, 0], [872, 604], [1196, 850], [1364, 1174], [1610, 1342], [1934, 1588], [2102, 1912], [2348, 2080], [2672, 2326], [2840, 2650], [3086, 2818], [3410, 3064]]
};

/** One variant's twelve calls: tokens sent, tokens read from the cache (the shared part, or nothing when it is under the minimum), tokens written, and the cost. */
export function ledger(variant, { minPrefix, read, write } = DEFAULTS) {
  const rows = RECORDED[variant].map(([sent, shared], i) => {
    const cached = shared >= minPrefix ? shared : 0;
    const written = sent - cached;
    return { step: i + 1, sent, shared, cached, written, cost: PRICE_IN * (read * cached + write * written) };
  });
  const sent = rows.reduce((s, r) => s + r.sent, 0);
  const cached = rows.reduce((s, r) => s + r.cached, 0);
  return { variant, rows, sent, cached, share: cached / sent, cost: rows.reduce((s, r) => s + r.cost, 0), tooShort: rows.filter((r) => r.shared > 0 && r.cached === 0).length };
}

/** The same prompts with no cache at all: every token at the plain input price (the lesson prints this for the stable prompts). */
export const noCacheCost = (variant = 'stable') => RECORDED[variant].reduce((s, [sent]) => s + sent, 0) * PRICE_IN;

/** The first place the prompt changed, as a share of the call: shared / sent for one row. */
export const sharedShare = (row) => (row.sent ? row.shared / row.sent : 0);
