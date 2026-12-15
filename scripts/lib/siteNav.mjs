// The links every pre-rendered page ends with: the curricula, and the pages that are not lessons (practice, paths, topic guides, videos,
// the labs, the trust pages). A crawler that does not run the app (or runs it later) reaches every one of them from every page in one step,
// so no page of the site is more than two links from any other, and a page such as /tools/ that only the app's menu led to is no longer an
// island. Built from the same sources as the app's footer (webapp/src/config/siteLinks.js, trust.js), so the two say the same.
import { SITE_LINKS } from '../../webapp/src/config/siteLinks.js';
import { TRUST } from '../../webapp/src/config/trust.js';
import { escapeHtml as esc } from '../../webapp/src/lib/seo/shellPage.js';
import { shortTitle } from '../../webapp/src/lib/curriculum/curriculumPosition.js';

// [address, words]: the places that are pages of their own. An address that no page answers is left out (a check reports it).
export const PLACES = [
  ['/practice/', 'Practice: coding problems, quizzes and interview questions'],
  ['/paths/', 'Learning paths'],
  ['/topics/', 'Topic guides'],
  ['/videos/', 'Video lectures'],
  ['/ai-concepts/', 'AI concepts, explained with a demo'],
  [SITE_LINKS.tools.url, `${SITE_LINKS.tools.label}: interactive networking tools`],
  [SITE_LINKS.tracker.url, SITE_LINKS.tracker.label],
  [SITE_LINKS.studyPacks.url, SITE_LINKS.studyPacks.label],
  ['/practice/problem-map/', 'Problem map of the SDE Program'],
  ['/concept-map/', 'Backend concept map'],
  ['/projects/', 'Guided backend projects'],
  ['/roadmap/', 'Roadmap: what is built and what is next'],
  ['/glossary/', 'Data science glossary']
];
export const ABOUT = [
  [TRUST.about.url, TRUST.about.label],
  [TRUST.contact.url, TRUST.contact.label],
  [TRUST.corrections.url, TRUST.corrections.label],
  ['/privacy', 'Privacy'],
  ['/terms', 'Terms']
];

/**
 * @param {object} input
 * @param {any[]} input.tree       docs-index.json's tree
 * @param {string[]} input.curricula   the curricula's folders, in the order the site shows them (site.config.json -> content.curricula)
 * @param {(file: string) => string | null} input.urlOf  a module's file to its address
 * @param {(url: string) => boolean} input.exists   whether the page at an address was built
 * @returns {string} the HTML of a <footer>, or '' when there is nothing to link to
 */
export function siteNav({ tree, curricula, urlOf, exists }) {
  const learn = curricula
    .map((id) => tree.find((n) => n.path === id))
    .filter((n) => n && n.file && urlOf(n.file))
    .map((n) => `<li><a href="${esc(urlOf(n.file))}">${esc(shortTitle(n))}</a></li>`);
  const list = (items) => items.filter(([url]) => exists(url)).map(([url, text]) => `<li><a href="${esc(url)}">${esc(text)}</a></li>`);
  const places = list(PLACES);
  const about = list(ABOUT);
  if (!learn.length && !places.length && !about.length) return '';
  const section = (heading, items) => (items.length ? `<section><h2>${esc(heading)}</h2><ul>${items.join('')}</ul></section>` : '');
  return `<footer><nav aria-label="Site">${section('Learn', learn)}${section('Practise and explore', places)}${section('About this site', about)}</nav></footer>`;
}
