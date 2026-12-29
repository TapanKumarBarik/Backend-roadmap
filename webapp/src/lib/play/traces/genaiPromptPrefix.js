// Lesson 00 of the Prompt Engineering track: Program 1 (block hashes and the bill) written out in JavaScript. A serving system cuts a prompt into 16-token blocks, gives each block an identity
// that covers the block and everything before it, and reuses blocks of earlier requests only up to the first miss. Words stand in for tokens, as in the lesson.
// The lesson hashes each block with sha256 chained onto the block before; two blocks get the same hash exactly when every token up to the end of the block is the same, so here the identity
// of a block is that prefix itself (the same equality, without a hash function).

export const BLOCK = 16;
/** The lesson's made-up round numbers: dollars per million uncached input tokens, and the price of a cached read as a share of it. */
export const PRICE = 2.0;
export const DISCOUNT = 0.1;
export const POLICY = Array.from({ length: 96 }, (_, i) => `rule${i}`);
export const QUERIES = [
  { ts: '08:00:01', q: 'refund duplicate charge order 101' },
  { ts: '08:00:05', q: 'cancel annual plan order 102' },
  { ts: '08:00:09', q: 'update billing address order 103' },
  { ts: '08:00:14', q: 'request invoice copy order 104' }
];
export const LAYOUTS = ['volatile', 'static'];

/** The identity of every full block of `tokens`: block i is the whole prefix up to its last token. A last partial block has no identity and is never reused. */
export function blockKeys(tokens) {
  const keys = [];
  for (let i = 0; i < Math.floor(tokens.length / BLOCK) * BLOCK; i += BLOCK) keys.push(tokens.slice(0, i + BLOCK).join(' '));
  return keys;
}

/** The tokens of one request: the timestamp token first ("volatile") or after the 96 policy tokens ("static"), then the question's words. */
export function promptTokens(layout, query) {
  const ts = `ts=${query.ts}`;
  const words = query.q.split(' ');
  return layout === 'volatile' ? [ts, ...POLICY, ...words] : [...POLICY, ts, ...words];
}

/** How many leading blocks of `keys` an earlier request already stored: reuse stops at the first miss. */
export function reusedBlocks(keys, seen) {
  let hit = 0;
  for (const key of keys) {
    if (!seen.has(key)) break;
    hit += 1;
  }
  return hit;
}

/** Program 1's run(layout) request by request: for each, its tokens, its block count, how many leading blocks were reused and the running totals. */
export function requests(layout) {
  const seen = new Set();
  let total = 0;
  let cached = 0;
  return QUERIES.map((query) => {
    const tokens = promptTokens(layout, query);
    const keys = blockKeys(tokens);
    const hit = reusedBlocks(keys, seen);
    keys.forEach((k) => seen.add(k));
    total += tokens.length;
    cached += hit * BLOCK;
    return { query, tokens: tokens.length, blocks: keys.length, hit, tail: tokens.length - keys.length * BLOCK, tsBlock: layout === 'volatile' ? 0 : Math.floor(POLICY.length / BLOCK), total, cached };
  });
}

/** The made-up input cost of `cached` reused tokens among `total`: (cached x 0.1 + the rest) x 2.00 / 1e6 dollars. */
export const cost = (total, cached) => ((cached * DISCOUNT + (total - cached)) * PRICE) / 1e6;

/** The two lines Program 1 printed first: totals for a layout over the four requests. */
export function summary(layout) {
  const rows = requests(layout);
  const last = rows[rows.length - 1];
  return { total: last.total, cached: last.cached, share: (100 * last.cached) / last.total, cost: cost(last.total, last.cached) };
}

/** Program 1's second half: a 96-token prompt `w0 ... w95` is sent once, then again with the token at `pos` replaced; how many of its 6 blocks the second request reuses. */
export function changeAt(pos) {
  const base = Array.from({ length: 96 }, (_, i) => `w${i}`);
  const changed = [...base.slice(0, pos), 'CHANGED', ...base.slice(pos + 1)];
  const hit = reusedBlocks(blockKeys(changed), new Set(blockKeys(base)));
  return { hit, blocks: blockKeys(base).length, tokens: hit * BLOCK };
}

/** The seven positions the lesson printed. */
export const PRINTED_POSITIONS = [0, 15, 16, 47, 48, 80, 95];
