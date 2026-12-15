// /glossary/: the data science glossary (content/glossary.json). Every term has a short definition in plain words, sometimes a formula, the lesson that teaches it and the terms it is
// read beside. The page is plain HTML written at build time, so a reader without scripts and a search engine get every term; the page's own script (webapp/src/tools/glossary.js) only
// filters the list. The rules (a lesson that exists, a related term that exists, a definition of a sensible length) are in glossaryProblems and are checked by
// scripts/check/check-glossary.mjs, part of `npm run check`.
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_ROOT, isPlaceholderText } from './config.mjs';
import { moduleUrl } from '../../webapp/src/lib/curriculum/moduleUrl.js';

export const GLOSSARY_FILE = path.join(CONTENT_ROOT, 'glossary.json');
export const loadGlossary = () => JSON.parse(fs.readFileSync(GLOSSARY_FILE, 'utf8'));

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/%/g, '&#37;');

/** The address fragment of a term: "A/B test" is "a-b-test". */
export const slugOf = (term) => String(term).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Whether a lesson path ("ml/04-.../05-...") is a written module, not a placeholder. */
export function lessonIsWritten(lesson) {
  const file = path.join(CONTENT_ROOT, lesson, 'README.md');
  return fs.existsSync(file) && !isPlaceholderText(fs.readFileSync(file, 'utf8'));
}

/** The title of a lesson as its first heading says it, without the "Module 04:" in front. */
export function lessonTitle(lesson) {
  const file = path.join(CONTENT_ROOT, lesson, 'README.md');
  const heading = fs.readFileSync(file, 'utf8').split('\n').find((line) => /^#\s+\S/.test(line));
  return (heading || lesson).replace(/^#\s+/, '').replace(/^(?:Module|Lesson)\s+\d+\s*[:.-]\s*/i, '').trim();
}

/**
 * What is wrong with the glossary, one sentence each; empty for a good one.
 * @param {any} doc the parsed file
 * @param {(lesson: string) => boolean} isWritten whether a lesson path is a written lesson
 * @returns {string[]}
 */
export function glossaryProblems(doc, isWritten = lessonIsWritten) {
  const problems = [];
  if (!doc || !Array.isArray(doc.groups) || !Array.isArray(doc.terms)) return ['glossary.json needs "groups" and "terms"'];
  const groups = new Set();
  for (const group of doc.groups) {
    if (!/^[a-z][a-z0-9-]*$/.test(group.id || '')) problems.push(`group "${group.id}": the id must be lower case letters and numbers`);
    if (groups.has(group.id)) problems.push(`group "${group.id}" is listed twice`);
    groups.add(group.id);
    if (!group.title || group.title.length > 40) problems.push(`group "${group.id}": the title must be 1 to 40 characters`);
    if (!group.blurb || group.blurb.length > 100) problems.push(`group "${group.id}": the blurb must be 1 to 100 characters`);
  }
  const names = new Set(doc.terms.map((t) => String(t.term).toLowerCase()));
  const slugs = new Set();
  const seen = new Set();
  const perGroup = {};
  for (const t of doc.terms) {
    const who = `term "${t.term}"`;
    if (typeof t.term !== 'string' || t.term.length < 2 || t.term.length > 40) { problems.push(`${who}: the name must be 2 to 40 characters`); continue; }
    if (seen.has(t.term.toLowerCase())) problems.push(`${who} is listed twice`);
    seen.add(t.term.toLowerCase());
    const slug = slugOf(t.term);
    if (slugs.has(slug)) problems.push(`${who}: another term has the same address fragment "${slug}"`);
    slugs.add(slug);
    if (!groups.has(t.group)) problems.push(`${who}: the group "${t.group}" does not exist`);
    perGroup[t.group] = (perGroup[t.group] || 0) + 1;
    if (typeof t.definition !== 'string' || t.definition.length < 40 || t.definition.length > 260 || /\n/.test(t.definition) || !t.definition.endsWith('.')) {
      problems.push(`${who}: the definition must be one line of 40 to 260 characters ending in a full stop`);
    }
    if (t.formula !== undefined && (typeof t.formula !== 'string' || t.formula.length > 80 || /\n/.test(t.formula))) problems.push(`${who}: the formula must be one line of at most 80 characters`);
    if (t.lesson !== undefined && !isWritten(t.lesson)) problems.push(`${who}: the lesson "${t.lesson}" is not a written lesson`);
    if (t.related !== undefined) {
      if (!Array.isArray(t.related) || t.related.length > 4) problems.push(`${who}: "related" must be a list of at most 4 terms`);
      else {
        for (const r of t.related) {
          if (!names.has(String(r).toLowerCase())) problems.push(`${who}: the related term "${r}" is not in the glossary`);
          if (String(r).toLowerCase() === t.term.toLowerCase()) problems.push(`${who} is related to itself`);
        }
        if (new Set(t.related).size !== t.related.length) problems.push(`${who}: a related term is listed twice`);
      }
    }
  }
  for (const group of doc.groups) if ((perGroup[group.id] || 0) < 5) problems.push(`group "${group.id}" has fewer than 5 terms`);
  return problems;
}

/** The terms in A to Z order, as [letter, terms[]] pairs. A name that does not start with a letter goes under "#". */
export function byLetter(terms) {
  const sorted = [...terms].sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }));
  const letters = [];
  for (const t of sorted) {
    const first = t.term[0].toUpperCase();
    const letter = /[A-Z]/.test(first) ? first : '#';
    if (!letters.length || letters[letters.length - 1][0] !== letter) letters.push([letter, []]);
    letters[letters.length - 1][1].push(t);
  }
  return letters;
}

/** The structured data: a DefinedTermSet, so a search engine reads the page as a glossary. */
export function glossaryJsonLd(doc, siteUrl) {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: 'Data science glossary',
    url: `${siteUrl}/glossary/`,
    hasDefinedTerm: doc.terms.map((t) => ({ '@type': 'DefinedTerm', name: t.term, description: t.definition, url: `${siteUrl}/glossary/#t-${slugOf(t.term)}` }))
  };
}

/** The body of the page: the controls, the A to Z strip and every term, then the structured data. */
export function glossaryHtml(doc, siteUrl, titleOf = lessonTitle) {
  const byId = new Map(doc.terms.map((t) => [t.term.toLowerCase(), t]));
  const groupTitle = Object.fromEntries(doc.groups.map((g) => [g.id, g.title]));
  const counts = Object.fromEntries(doc.groups.map((g) => [g.id, doc.terms.filter((t) => t.group === g.id).length]));
  const letters = byLetter(doc.terms);

  const buttons = [`<button type="button" class="tool-btn" data-group="all" aria-pressed="true">All <span class="gl-n">${doc.terms.length}</span></button>`]
    .concat(doc.groups.map((g) => `<button type="button" class="tool-btn" data-group="${esc(g.id)}" aria-pressed="false" title="${esc(g.blurb)}">${esc(g.title)} <span class="gl-n">${counts[g.id]}</span></button>`)).join('');
  const controls = '<div class="tool-card gl-controls">'
    + '<label class="gl-label" for="gl-q">Search the terms</label>'
    + '<input id="gl-q" class="gl-search" type="search" placeholder="for example: recall, p-value, LoRA" autocomplete="off" spellcheck="false">'
    + `<div class="gl-groups" role="group" aria-label="Show one group">${buttons}</div>`
    + `<p id="gl-count" class="gl-count" aria-live="polite">${doc.terms.length} terms</p>`
    + '</div>';
  const strip = `<nav class="gl-az" aria-label="Jump to a letter">${letters.map(([l]) => `<a href="#gl-letter-${l === '#' ? 'num' : l}">${l}</a>`).join('')}</nav>`;

  const sections = letters.map(([letter, terms]) => {
    const items = terms.map((t) => {
      const id = `t-${slugOf(t.term)}`;
      const formula = t.formula ? `<p class="gl-formula"><code>${esc(t.formula)}</code></p>` : '';
      const learn = t.lesson ? `<a class="gl-lesson" href="${esc(moduleUrl(`${t.lesson}/README.md`))}">${esc(titleOf(t.lesson))}</a>` : '';
      const related = (t.related || []).map((name) => `<a href="#t-${slugOf(byId.get(name.toLowerCase()).term)}">${esc(byId.get(name.toLowerCase()).term)}</a>`).join(', ');
      const meta = [learn ? `<span class="gl-meta-label">Lesson:</span> ${learn}` : '', related ? `<span class="gl-meta-label">See also:</span> ${related}` : ''].filter(Boolean).join(' <span aria-hidden="true">·</span> ');
      const search = esc(`${t.term} ${t.definition}`.toLowerCase());
      return `<article class="gl-term" id="${id}" data-group="${esc(t.group)}" data-search="${search}"><h3><a href="#${id}">${esc(t.term)}</a></h3>`
        + `<span class="gl-tag">${esc(groupTitle[t.group])}</span><p class="gl-def">${esc(t.definition)}</p>${formula}${meta ? `<p class="gl-meta">${meta}</p>` : ''}</article>`;
    }).join('');
    const anchor = letter === '#' ? 'num' : letter;
    return `<section class="gl-letter" id="gl-letter-${anchor}" aria-labelledby="gl-letter-${anchor}-h"><h2 id="gl-letter-${anchor}-h">${esc(letter)}</h2>${items}</section>`;
  }).join('');

  const ld = JSON.stringify(glossaryJsonLd(doc, siteUrl)).replace(/</g, '\\u003c').replace(/%/g, '\\u0025');
  return `${controls}${strip}<div id="gl-list">${sections}</div><p id="gl-empty" class="gl-empty" hidden>No term matches. Try a shorter word, or pick All.</p>`
    + `<script type="application/ld+json">${ld}</script>`;
}
