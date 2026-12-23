// Where a problem sits among the others, for the previous and next buttons and the list of problems beside the editor. A "ladder" is a run of problems
// whose files are `<name>-1`, `<name>-2`, ... in one topic (lld-library-1, -2, -3: each step changes the class of the step before); a problem that is not on a
// ladder is placed among the problems of its topic, in the order the Practice map shows them. Pure: the catalog's cards and the reader's marks come in.
import { statusOf } from '../codeProgress.js';

const STEP = /^(.*)-(\d+)$/;

/** `{ base, step }` for a slug that ends in a step number, else null. */
export function stepOf(slug) {
  const found = STEP.exec(String(slug || ''));
  return found ? { base: found[1], step: Number(found[2]) } : null;
}

/** A ladder's name from a step's title: "Library Lending, Step 2: Fines" -> "Library Lending". */
export const ladderName = (title) => String(title || '').replace(/[,:]?\s*Step\s+\d+.*$/i, '').trim();

/**
 * The ladder `slug` is on: `{ name, steps: [card], index }` with the steps in order, or null when it is on none (fewer than two steps with its name in its topic).
 * @param {string} slug
 * @param {{ slug: string, title: string, topic: string }[]} cards
 */
export function ladderOf(slug, cards) {
  const own = stepOf(slug);
  const here = (cards || []).find((c) => c.slug === slug);
  if (!own || !here) return null;
  const steps = cards
    .filter((c) => c.topic === here.topic && stepOf(c.slug) && stepOf(c.slug).base === own.base)
    .sort((a, b) => stepOf(a.slug).step - stepOf(b.slug).step);
  if (steps.length < 2) return null;
  return { name: ladderName(here.title) || own.base, steps, index: steps.findIndex((c) => c.slug === slug) };
}

/**
 * The previous and next problem of `list` around `slug`, and the place in it: `{ prev, next, index, total }` (`prev` and `next` are cards or null; `index` is
 * from 0, and -1 when `slug` is not in the list).
 */
export function around(list, slug) {
  const items = list || [];
  const index = items.findIndex((c) => c.slug === slug);
  return { prev: index > 0 ? items[index - 1] : null, next: index >= 0 && index < items.length - 1 ? items[index + 1] : null, index, total: items.length };
}

/**
 * What the buttons and the list need for one problem: `kind` is 'ladder' when it is on one and 'topic' otherwise; `list` is the cards the position is in;
 * `group` is its topic's group ({ id, label, problems, solved, total }) from codeProgress.groupByTopic.
 */
export function placeOf(slug, cards, groups) {
  const ladder = ladderOf(slug, cards);
  const group = (groups || []).find((g) => g.problems.some((p) => p.slug === slug)) || null;
  if (ladder) return { kind: 'ladder', name: ladder.name, list: ladder.steps, group, ...around(ladder.steps, slug) };
  const list = group ? group.problems : [];
  return { kind: 'topic', name: group ? group.label : '', list, group, ...around(list, slug) };
}

/** The ticks for a list of cards: [{ ...card, status }] with 'done', 'wip' or 'todo'. */
export const withStatus = (list, statusMap) => (list || []).map((c) => ({ ...c, status: statusOf(c.slug, statusMap) }));
