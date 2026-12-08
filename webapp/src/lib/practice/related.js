// The problems to suggest beside a coding problem: first the ones its file picks (`related`: each a slug, or { slug, why } with a line on what the two
// share), then more of its topic, unsolved first and nearest in difficulty, until there are `max`. Pure: the catalog's cards and the progress marks come
// in, the cards to show go out. Adding a related problem is one line in the problem's file (content/practice/code/<slug>.json).
import { statusOf } from './codeProgress.js';

const STATUS_ORDER = { wip: 0, todo: 1, done: 2 };

/** A problem file's `related` as [{ slug, why }]; a plain slug has no `why`. */
export const relatedRefs = (related) => (Array.isArray(related) ? related : [])
  .map((r) => (typeof r === 'string' ? { slug: r, why: '' } : { slug: r && r.slug, why: (r && typeof r.why === 'string' && r.why) || '' }))
  .filter((r) => typeof r.slug === 'string' && r.slug);

/**
 * The cards to show beside `problem` ({ slug, topic, difficulty, related }): each catalog card ({ slug, title, topic, difficulty, ... }) with
 * `why` ('' when not picked), `picked` and `status` ('done', 'wip' or 'todo'). Every picked problem that is in the catalog is shown, in the file's order;
 * the topic fills the rest up to `max`. `levels` is the difficulty ids from easiest.
 */
export function relatedProblems(problem, cards, statusMap, levels, max = 4) {
  if (!problem || !Array.isArray(cards)) return [];
  const bySlug = new Map(cards.map((c) => [c.slug, c]));
  const seen = new Set([problem.slug]);
  const picked = [];
  for (const { slug, why } of relatedRefs(problem.related)) {
    const card = bySlug.get(slug);
    if (!card || seen.has(slug)) continue;
    seen.add(slug);
    picked.push({ ...card, why, picked: true, status: statusOf(slug, statusMap) });
  }
  const rank = (difficulty) => { const i = levels.indexOf(difficulty); return i === -1 ? levels.length : i; };
  const here = rank(problem.difficulty);
  const more = cards
    .filter((c) => c.topic === problem.topic && !seen.has(c.slug))
    .map((c) => ({ ...c, why: '', picked: false, status: statusOf(c.slug, statusMap) }))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
      || Math.abs(rank(a.difficulty) - here) - Math.abs(rank(b.difficulty) - here)
      || rank(a.difficulty) - rank(b.difficulty)
      || a.title.localeCompare(b.title));
  return [...picked, ...more.slice(0, Math.max(0, max - picked.length))];
}
