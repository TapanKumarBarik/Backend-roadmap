// Lesson 17 of the OpenAI track: Section 3's router written out in JavaScript. Hard constraints remove models; only then does cost choose among what is left.
// The catalogue, its prices (made-up USD per million tokens) and its quality tiers (made-up labels, 1 = basic, 3 = strongest) are the lesson's.

export const CATALOG = [
  { name: 'local-small', context: 8000, tools: false, priceIn: 0.0, priceOut: 0.0, tier: 1, local: true },
  { name: 'hosted-small', context: 128000, tools: true, priceIn: 0.1, priceOut: 0.4, tier: 1, local: false },
  { name: 'hosted-medium', context: 200000, tools: true, priceIn: 1.0, priceOut: 4.0, tier: 2, local: false },
  { name: 'hosted-large', context: 200000, tools: true, priceIn: 5.0, priceOut: 25.0, tier: 3, local: false }
];

/** The six requests of the lesson: tokens in and out, whether it needs tools, the lowest acceptable tier and whether it is private. */
export const CASES = [
  { id: 'classify', name: 'short classification', tokensIn: 300, tokensOut: 5, needsTools: false, minTier: 1, isPrivate: false },
  { id: 'summary', name: 'long document summary', tokensIn: 60000, tokensOut: 800, needsTools: false, minTier: 1, isPrivate: false },
  { id: 'agent', name: 'tool-using agent step', tokensIn: 3000, tokensOut: 200, needsTools: true, minTier: 2, isPrivate: false },
  { id: 'reasoning', name: 'hard reasoning task', tokensIn: 4000, tokensOut: 1500, needsTools: false, minTier: 3, isPrivate: false },
  { id: 'noteShort', name: 'private note, short', tokensIn: 500, tokensOut: 100, needsTools: false, minTier: 1, isPrivate: true },
  { id: 'noteLong', name: 'private note, long', tokensIn: 30000, tokensOut: 500, needsTools: false, minTier: 1, isPrivate: true }
];

/** What one model says about one request: every hard constraint it fails (empty when it is eligible), and what the request would cost on it in dollars. */
export function judge(model, r) {
  const reasons = [];
  if (model.context < r.tokensIn + r.tokensOut) reasons.push({ rule: 'context', have: model.context, need: r.tokensIn + r.tokensOut });
  if (r.needsTools && !model.tools) reasons.push({ rule: 'tools' });
  if (model.tier < r.minTier) reasons.push({ rule: 'tier', have: model.tier, need: r.minTier });
  if (r.isPrivate && !model.local) reasons.push({ rule: 'private' });
  return { model, reasons, eligible: reasons.length === 0, cost: (r.tokensIn * model.priceIn + r.tokensOut * model.priceOut) / 1e6 };
}

/** The lesson's `route`: filter by every hard constraint, then take the cheapest of what is left (the first one on a tie); none left means refuse. */
export function route(r) {
  const rows = CATALOG.map((m) => judge(m, r));
  const ok = rows.filter((x) => x.eligible);
  let best = null;
  for (const x of ok) if (!best || x.cost < best.cost) best = x;
  return { rows, eligible: ok.length, chosen: best ? best.model.name : null, why: best ? `${ok.length} of ${CATALOG.length} models eligible` : 'no model satisfies the constraints' };
}
