import { stripOrdinal, shortTitle } from './curriculumPosition.js';

// The <title> of every page, which is what a search result shows first and cuts off at about 60 characters.
// So it opens with the topic, not with the folder's number ("Module 05: HTTP Responses and Status Codes" spent
// its first nine characters on where the page sits in a list), and no two pages may share one ("Capstone
// Project" is the name of thirty-two modules). A page whose topic is not unique gets the places it lives in
// after it, nearest first, until it is: "Capstone Project — Authentication and Authorization".
//
// Built from the module index, once, and used by the build (scripts/build/prerender.mjs) and by the app (which
// sets the title as the reader moves between modules), so the two can never disagree.

export const TITLE_MAX_LENGTH = 60;
// A heading longer than this loses its last clause or list item in the title (the page's own h1 keeps all of it): a result is cut at about
// 600 pixels, which is 55 to 65 characters, and a title cut by the search engine ends in "..." in the middle of a thought.
export const TITLE_SOFT_MAX = 62;
// ...but never to less than this, which would leave too little to say what the page is.
const TITLE_LEAST = 24;
const BRAND_SEPARATOR = ' · ';
const QUALIFIER_SEPARATOR = ' — ';

// What survives of a heading's inline markdown in a plain-text title.
const plain = (text) => (text || '').replace(/[`*]/g, '').trim();

export function topicOf(node) {
  const raw = node.title || node.name || '';
  return plain(stripOrdinal(raw)) || plain(raw);
}

const CLAUSE_END = /,\s|\s&\s|:\s|\s[—–|]\s|\s-\s|\s\(/g;
const balanced = (text) => (text.match(/\(/g) || []).length === (text.match(/\)/g) || []).length;

/**
 * `title` without its last clause or list item, as many as it takes to fit: "JWT Deep Dive: Signatures, Vulnerabilities & Token Rotation"
 * is "JWT Deep Dive: Signatures, Vulnerabilities". A title that fits is returned as it is, and so is one that no clause end brings to
 * a fitting length that still says what the page is.
 */
export function shortenTitle(title, max = TITLE_SOFT_MAX) {
  let kept = title;
  while (kept.length > max || !balanced(kept)) {
    const at = [...kept.matchAll(CLAUSE_END)].map((m) => m.index).filter((i) => i >= TITLE_LEAST).at(-1);
    if (at === undefined) return title;
    kept = kept.slice(0, at);
  }
  return kept.length >= TITLE_LEAST ? kept : title;
}

// How a page is named when it qualifies another: a curriculum by the part of its title before the colon.
const labelOf = (node, isRoot) => (isRoot ? plain(shortTitle(node)) : topicOf(node));

// { [file]: { title, full } } for every page in the tree. `title` is the unique, topic-first name; `full` adds the
// site's name after it when the whole thing still fits.
export function buildPageTitles(tree, brand, maxLength = TITLE_MAX_LENGTH) {
  const entries = [];
  (function walk(nodes, above) {
    for (const node of nodes) {
      if (node.file) entries.push({ node, topic: topicOf(node), above, depth: 0 });
      if (node.children && node.children.length) walk(node.children, node.file ? [{ node, isRoot: above.length === 0 }, ...above] : above);
    }
  })(tree, []);

  for (const entry of entries) entry.labels = entry.above.map((a) => labelOf(a.node, a.isRoot));
  const nameAt = (e) => (e.depth === 0 ? e.topic : e.topic + QUALIFIER_SEPARATOR + e.labels.slice(0, e.depth).join(', '));

  // Deepen every page that shares its name with another, one level at a time, until nothing changes.
  for (let changed = true; changed;) {
    changed = false;
    const byName = new Map();
    for (const e of entries) {
      const key = nameAt(e).toLowerCase();
      byName.set(key, (byName.get(key) || []).concat(e));
    }
    for (const group of byName.values()) {
      if (group.length < 2) continue;
      for (const e of group) {
        if (e.depth < e.labels.length) { e.depth += 1; changed = true; }
      }
    }
  }

  // Cut every long name to what a result shows, but never into another page's name: a page whose short name is taken keeps its whole one.
  const shorten = entries.map((e) => shortenTitle(nameAt(e)));
  for (let changed = true; changed;) {
    changed = false;
    const owners = new Map();
    entries.forEach((e, i) => owners.set(shorten[i].toLowerCase(), (owners.get(shorten[i].toLowerCase()) || []).concat(i)));
    for (const group of owners.values()) {
      if (group.length < 2) continue;
      for (const i of group) {
        const whole = nameAt(entries[i]);
        if (shorten[i] !== whole) { shorten[i] = whole; changed = true; }
      }
    }
  }

  const titles = {};
  entries.forEach((e, i) => {
    const title = shorten[i];
    const full = title + BRAND_SEPARATOR + brand;
    titles[e.node.file] = { title, full: full.length <= maxLength ? full : title };
  });
  return titles;
}
