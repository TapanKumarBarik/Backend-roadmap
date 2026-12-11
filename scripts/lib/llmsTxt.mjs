// /llms.txt: a short, plain-text map of the site for the assistants and answer engines that read a site at the moment someone asks about it
// (https://llmstxt.org). It names what the site is, then links each curriculum and each kind of page with a line on what it holds, so that
// a tool working for a reader finds the right page in one step instead of guessing. It is a courtesy to readers' tools, not a licence: what
// the site's crawlers may do is in robots.txt, which is unchanged.
import { shortTitle } from '../../webapp/src/lib/curriculum/curriculumPosition.js';
import { ABOUT, PLACES } from './siteNav.mjs';

/**
 * @param {object} input
 * @param {string} input.site          the site's address, "https://example.com"
 * @param {string} input.name
 * @param {string} input.description   what the site is, in a sentence
 * @param {any[]} input.tree           docs-index.json's tree
 * @param {string[]} input.curricula   the curricula's folders, in the order the site shows them
 * @param {(file: string) => string | null} input.urlOf
 * @param {(file: string) => string | undefined} input.descriptionOf   a page's meta description, by its file
 * @param {(url: string) => boolean} input.exists   whether the page at an address was built
 * @returns {string}
 */
export function llmsTxt({ site, name, description, tree, curricula, urlOf, descriptionOf, exists }) {
  const one = (text) => String(text || '').replace(/\s+/g, ' ').trim();
  const entry = (url, label, about) => `- [${one(label)}](${site}${url})${about ? `: ${one(about)}` : ''}`;
  const courses = curricula
    .map((id) => tree.find((n) => n.path === id))
    .filter((n) => n && n.file && urlOf(n.file))
    .map((n) => entry(urlOf(n.file), shortTitle(n), descriptionOf(n.file)));
  const places = PLACES.filter(([url]) => exists(url)).map(([url, label]) => entry(url, label));
  const about = ABOUT.filter(([url]) => exists(url)).map(([url, label]) => entry(url, label));
  const section = (heading, lines) => (lines.length ? `## ${heading}\n\n${lines.join('\n')}\n` : '');
  return [
    `# ${name}\n\n> ${one(description)}\n`,
    'Free to read, no sign-in needed. Every lesson is a page of its own with code, diagrams and a worked example; practice problems run in the browser.\n',
    section('Curricula', courses),
    section('Practice and tools', places),
    section('About', about)
  ].filter(Boolean).join('\n');
}
