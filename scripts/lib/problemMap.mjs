// The practice problem map, in the order of the SDE program: its lectures numbered in sequence, each opening to the problems of its days, in order, with which of them are on the
// site yet. Three files kept by the people who write the problems feed it (docs/practice-import/): problem-map.json (every problem, its topic, kind and difficulty, and whether the
// site has it), problems-by-day.json (what each lecture day sets, in order) and sde-program-blueprint.json (the tracks and lectures, and the days each covers). This reads them,
// checks them against each other and against the site, and writes the page's list (webapp/practice/problem-map/), so a reader and a search engine see every problem without a script.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, CONTENT_ROOT, isPlaceholderText } from './config.mjs';
import { CODE_TOPICS, CODE_SHELVES } from '../../webapp/src/config/code.js';
import { iconKeyFor, iconUse, iconSprite } from './problemMapIcons.mjs';
import { sharedGuideOf, loadPdfManifest, manifestPath } from './sdeProgram.mjs';

const DOCS = path.join(ROOT, 'docs', 'practice-import');
export const PROBLEM_MAP_FILE = path.join(DOCS, 'problem-map.json');
export const BY_DAY_FILE = path.join(DOCS, 'problems-by-day.json');
export const BLUEPRINT_FILE = path.join(DOCS, 'sde-program-blueprint.json');
/** The code problems the site has (the generated practice content): a problem "on the site" must be one of these. */
export const PRACTICE_CONTENT_FILE = path.join(ROOT, 'api', 'generated', 'practice-content.json');
export const SDE_DIR = 'sde-program';

export const KINDS = { code: 'Coding problem', quiz: 'Quiz question', design: 'Design exercise' };
export const STATUSES = { exists: 'On the site', todo: 'Coming soon' };
export const DIFFICULTIES = ['Very Easy', 'Easy', 'Medium', 'Hard', 'Very Hard'];
/** Topics the map has that the Practice Center has no shelf for yet. */
export const EXTRA_TOPICS = { 'databases-and-indexing': 'Databases & indexing', 'complexity-analysis': 'Complexity analysis', 'system-design': 'System design' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isText = (s) => typeof s === 'string' && s.trim().length > 0;
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const two = (n) => String(n).padStart(2, '0');

/**
 * The colour of each group of tracks in the blueprint (its "group" field). The colours themselves are in problem-map.css, three times (light, dark by the system, dark by choice), the way
 * lecture-hue.css writes the lecture colours; this says which group wears which. The order is the program's, and the eight were picked so that groups next to each other stay apart for a reader
 * who sees colour differently (scripts/lib/problemMapHue.test.mjs holds the CSS to the names below and to the contrast the text on them needs). A group with no colour here is drawn in ink.
 */
export const GROUP_HUES = {
  'Start here': 'start',
  'Problem solving foundations': 'foundations',
  'Advanced DSA': 'dsa',
  'CS fundamentals': 'cs',
  'Low-level design': 'lld',
  'High-level design': 'hld',
  'Data engineering': 'data',
  'Beyond code': 'beyond'
};
const hueAttr = (group) => (GROUP_HUES[group] ? ` data-hue="${GROUP_HUES[group]}"` : '');
/** "03-problem-solving-foundations-2" is track 03. */
const trackNumber = (dir) => (String(dir).match(/^(\d+)-/) || [])[1] || '';

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------- reading

const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);
export const loadProblemMap = (file = PROBLEM_MAP_FILE) => readJson(file, { problems: [] });

/** The slugs of the code problems the site has a page for (LLD problems have none). */
export function loadCodeSlugs(file = PRACTICE_CONTENT_FILE) {
  const { code } = readJson(file, { code: {} });
  return new Set(Object.entries(code || {}).filter(([, p]) => !(p.topic || '').startsWith('lld-')).map(([slug]) => slug));
}

/** Quiz assignments link to their question set in the Practice Center. */
export function loadQuizSlugs(file = PRACTICE_CONTENT_FILE) {
  return new Set(Object.keys(readJson(file, {}).quizzes || {}));
}

/**
 * The program: what each day sets, the tracks and lectures, the folder name of each lecture's page (the sorted folders of content/sde-program/<track>/), which lectures are
 * written, and the PDF of each written one (from the manifest npm run sde:pdfs keeps).
 */
export function loadProgram({ byDayFile = BY_DAY_FILE, blueprintFile = BLUEPRINT_FILE, sdeRoot = path.join(CONTENT_ROOT, SDE_DIR), pdfManifestFile = manifestPath() } = {}) {
  const byDay = readJson(byDayFile, { days: {} }).days || {};
  const blueprint = readJson(blueprintFile, { tracks: [] });
  const lectureDirs = {};
  const written = new Set();
  const shared = new Map();
  for (const t of blueprint.tracks || []) {
    const dir = path.join(sdeRoot, t.dir);
    lectureDirs[t.dir] = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
    // A lecture is written when its page no longer carries the "not written yet" marker (the same test the build uses to mark a page as planned).
    for (const lecture of lectureDirs[t.dir]) {
      const file = path.join(dir, lecture, 'README.md');
      if (!fs.existsSync(file)) continue;
      const markdown = fs.readFileSync(file, 'utf8');
      if (isPlaceholderText(markdown)) continue;
      const key = t.dir + '/' + lecture;
      written.add(key);
      const owner = sharedGuideOf(markdown, t.dir);
      if (owner) shared.set(key, owner);
    }
  }
  const pdfs = {};
  for (const [key, entry] of Object.entries(loadPdfManifest(pdfManifestFile).lectures || {})) pdfs[key] = { href: `/${entry.file}`, pages: entry.pages };
  for (const [key, owner] of shared) if (pdfs[owner]) pdfs[key] = pdfs[owner];
  return { byDay, blueprint, lectureDirs, written, pdfs };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------- the model

const normTitle = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** A day's problem is written "Good Pair [Google, Facebook]": the name, and the companies that asked it. */
export function splitName(raw) {
  const m = /^(.*?)\s*\[([^\]]*)\]\s*$/.exec(String(raw));
  return m ? { name: m[1].trim(), companies: m[2].split(',').map((c) => c.trim()).filter(Boolean) } : { name: String(raw).trim(), companies: [] };
}

/**
 * The map in program order: for each track, each lecture (numbered 1, 2, 3 ... across the whole program, whether or not it sets problems) with what it covers and the problems of its
 * days, in the order the days set them. `unresolved` is every day's problem the map has no entry for, `unscheduled` every problem of the map no day sets. A problem that comes
 * back on a later day is listed again there.
 */
export function buildProgram(map, { byDay, blueprint, lectureDirs = {}, written = new Set(), pdfs = {} }) {
  const byTitle = new Map(map.problems.map((p) => [normTitle(p.title), p]));
  const seen = new Set();
  const unresolved = [];
  let number = 0;
  const tracks = (blueprint.tracks || []).map((t) => ({
    dir: t.dir, title: t.title, group: t.group, blurb: t.blurb,
    lectures: (t.modules || []).map((mod, i) => {
      const problems = [];
      for (const day of mod.days || []) {
        for (const row of byDay[day] || []) {
          const { name, companies } = splitName(row.name);
          const problem = byTitle.get(normTitle(name));
          if (!problem) { unresolved.push(`day ${day}: ${row.name}`); continue; }
          problems.push({ problem, day, companies: [...new Set([...(problem.companies || []), ...companies])], again: seen.has(problem.slug) });
          seen.add(problem.slug);
        }
      }
      number += 1;
      const dir = (lectureDirs[t.dir] || [])[i] || null;
      const key = dir && `${t.dir}/${dir}`;
      const isWritten = Boolean(key && written.has(key));
      return { number, title: mod.title, days: mod.days || [], cover: (mod.cover || []).filter(isText), dir, written: isWritten, pdf: (isWritten && pdfs[key]) || null, problems };
    })
  }));
  return { tracks, unresolved, unscheduled: map.problems.filter((p) => !seen.has(p.slug)) };
}

/**
 * What is wrong with the map and the program, as a list of sentences (empty when it is fine). `codeSlugs` is the set of problems the site has; `program` (from buildProgram) is
 * optional: without it only the map itself is checked.
 * @param {{ problems?: any[], count?: number }} map
 * @param {{ codeSlugs: Set<string>, quizSlugs?: Set<string>, program?: { tracks: any[], unresolved: string[] } }} options
 * @returns {string[]}
 */
export function validateProblemMap(map, { codeSlugs, quizSlugs = new Set(), program }) {
  const problems = [];
  const list = Array.isArray(map.problems) ? map.problems : [];
  if (!list.length) return ['the map has no problems'];
  const seen = new Set();
  const topicLabels = topicLabelsOf();
  for (const [i, p] of list.entries()) {
    const at = `problem ${i + 1} (${p && p.slug})`;
    if (!p || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug || '')) { problems.push(`${at}: the slug must be lower-case words joined by hyphens`); continue; }
    if (seen.has(p.slug)) problems.push(`${at}: the slug is used twice`);
    seen.add(p.slug);
    if (!isText(p.title)) problems.push(`${at}: no title`);
    if (!isText(p.description)) problems.push(`${at}: no description`);
    if (!(p.kind in KINDS)) problems.push(`${at}: kind "${p.kind}" is not one of ${Object.keys(KINDS).join(', ')}`);
    if (!(p.status in STATUSES)) problems.push(`${at}: status "${p.status}" is not one of ${Object.keys(STATUSES).join(', ')}`);
    if (!DIFFICULTIES.includes(p.difficulty)) problems.push(`${at}: difficulty "${p.difficulty}" is not one of ${DIFFICULTIES.join(', ')}`);
    if (!(p.site_topic in topicLabels)) problems.push(`${at}: the topic "${p.site_topic}" has no name (add it to EXTRA_TOPICS in scripts/lib/problemMap.mjs, or use a topic of webapp/src/config/code.js)`);
    if (!Array.isArray(p.companies)) problems.push(`${at}: companies must be a list`);
    if (p.status === 'exists') {
      if (!p.existing_slug) problems.push(`${at}: it is on the site but has no existing_slug`);
      else if (p.kind === 'quiz') {
        if (!quizSlugs.has(p.existing_slug)) problems.push(`${at}: missing quiz set "${p.existing_slug}"`);
      } else if (p.kind !== 'code') problems.push(`${at}: only coding problems and quiz sets have practice pages`);
      else if (!codeSlugs.has(p.existing_slug)) problems.push(`${at}: existing_slug "${p.existing_slug}" is not a code problem of the site`);
    } else if (p.existing_slug) problems.push(`${at}: it has an existing_slug but its status is "${p.status}"`);
  }
  if (map.count !== undefined && map.count !== list.length) problems.push(`count says ${map.count}, the list has ${list.length}`);
  if (program) {
    for (const u of program.unresolved) problems.push(`a day sets a problem the map does not have: ${u}`);
    for (const t of program.tracks) {
      const dirs = t.lectures.filter((l) => l.dir).length;
      if (dirs !== t.lectures.length) problems.push(`track "${t.title}" has ${t.lectures.length} lectures in the blueprint and ${dirs} pages in content/${SDE_DIR}/${t.dir}/`);
    }
  }
  return problems;
}

/** The topic id -> name map: the Practice Center's topics, then the extra ones. */
export function topicLabelsOf() {
  return { ...Object.fromEntries(CODE_TOPICS.map((t) => [t.id, t.label])), ...EXTRA_TOPICS };
}

/** The topics in the order the Practice Center shows them (its shelves), then the rest. Only those the map has. */
export function topicOrderOf(map) {
  const present = new Set(map.problems.map((p) => p.site_topic));
  const all = [...CODE_SHELVES.flatMap((s) => s.topics), ...CODE_TOPICS.map((t) => t.id), ...Object.keys(EXTRA_TOPICS)];
  return [...new Set(all)].filter((id) => present.has(id));
}

export function problemMapStats(map, program) {
  const list = map.problems;
  const all = program ? program.tracks.flatMap((t) => t.lectures) : [];
  const lectures = all.filter((l) => l.problems.length);
  return {
    total: list.length, onSite: list.filter((p) => p.status === 'exists').length, soon: list.filter((p) => p.status !== 'exists').length,
    topics: new Set(list.map((p) => p.site_topic)).size, allLectures: all.length, written: all.filter((l) => l.written).length, lectures: lectures.length, entries: lectures.reduce((n, l) => n + l.problems.length, 0)
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------- the page

/** The strip of a lecture: one mark for each problem, filled more for a harder one. */
const strip = (problems) => (problems.length ? `<span class="pm-strip" aria-hidden="true">${problems.slice(0, 12).map(({ problem: p }) => `<i class="pm-mark pm-mark--${slugOf(p.difficulty)}"></i>`).join('')}</span>` : '');
const dayText = (days) => (!days.length ? '' : days.length === 1 ? `Day ${days[0]}` : `Days ${days[0]} to ${days[days.length - 1]}`);

// The map's descriptions are written for the people who fill it in, and some carry their working notes ("exact question not visible", "only the title is visible", "(likely ...)").
// A reader of the page should not see those: they are taken out here (the file is left as its keepers wrote it), and a problem left with nothing says its statement is being written.
const WORKING_NOTES = [
  /\s*[;,]?\s*(?:the )?exact (?:question|statement|text|question text|statement text)(?: text)? (?:is )?not visible(?: in the list)?\.?/gi,
  /\s*Need more info:\s*only the title is visible\.?/gi,
  /\s*\((?:likely|probably|possibly)[^)]*\)/gi
];
const BEING_WRITTEN = { code: 'A coding problem. The full statement is being written.', quiz: 'A quiz question. The full question is being written.', design: 'A design exercise. The full brief is being written.' };
export function publicDescription(p) {
  const original = String(p.description || '').trim();
  let text = original;
  for (const note of WORKING_NOTES) text = text.replace(note, '');
  text = text.replace(/,\s*likely\s+/gi, ', '); // "..., likely with matrix exponentiation": a guess, not the problem
  if (text !== original) text = text.replace(/\s+/g, ' ').replace(/\s+([.,;])(?!\.)/g, '$1').replace(/[;,]\s*$/, '').trim();
  if (text && text !== original && !/[.?!]$/.test(text)) text += '.';
  return text.length >= 20 ? text : (BEING_WRITTEN[p.kind] || BEING_WRITTEN.code);
}

/** One problem: its number in the lecture, its title (a link when it is on the site), its level, its kind, its status, what it asks, and who asked it. */
function itemHtml({ problem: p, day, companies, again }, n) {
  const onSite = p.status === 'exists';
  const route = p.kind === 'quiz' ? 'quiz' : 'code';
  const title = onSite ? `<a class="pm-title" href="/practice/${route}/${esc(p.existing_slug)}/">${esc(p.title)}</a>` : `<span class="pm-title">${esc(p.title)}</span>`;
  const meta = [day ? `Day ${day}` : '', again ? 'Comes back from an earlier day' : '', companies.length ? `Asked at ${companies.join(', ')}` : ''].filter(Boolean).join(' · ');
  return [
    `<li class="pm-item${onSite ? ' is-on-site' : ''}" data-slug="${esc(p.slug)}" data-topic="${esc(p.site_topic)}" data-difficulty="${esc(p.difficulty)}" data-kind="${esc(p.kind)}" data-status="${esc(p.status)}">`,
    `<span class="pm-n" aria-hidden="true">${n}</span>`,
    '<div class="pm-main">',
    `<div class="pm-head">${title}`,
    `<span class="pm-chip pm-chip--${slugOf(p.difficulty)}">${esc(p.difficulty)}</span>`,
    `<span class="pm-chip pm-chip--kind">${esc(KINDS[p.kind])}</span>`,
    `<span class="pm-chip ${onSite ? 'pm-chip--site' : 'pm-chip--soon'}">${esc(STATUSES[p.status])}</span></div>`,
    `<p class="pm-desc">${esc(publicDescription(p))}</p>`,
    meta ? `<p class="pm-meta">${esc(meta)}</p>` : '',
    '</div></li>'
  ].filter(Boolean).join('');
}

/** A lecture as a block on the overview: its number, its icon, its name, the day, how many problems and how hard, and how many are on the site. It opens the lecture's own view (#lecture-N). */
function cardHtml(lecture, label) {
  const n = lecture.problems.length;
  const on = lecture.problems.filter(({ problem }) => problem.status === 'exists').length;
  const meta = [dayText(lecture.days), n ? plural(n, 'problem') : lecture.written ? 'Exercises in the notes' : 'No problems yet'].filter(Boolean).join(' · ');
  const ready = lecture.written ? '<span class="pm-chip pm-chip--ready">Notes ready</span>' : '';
  const foot = n
    ? `${strip(lecture.problems)}${on ? `<span class="pm-chip pm-chip--site">${on} on the site</span>` : ''}${ready}`
    : ready || '<span class="pm-chip pm-chip--soon">Notes coming soon</span>';
  return [
    `<li class="pm-cell"><a class="pm-card${n || lecture.written ? '' : ' pm-card--empty'}${lecture.written ? ' pm-card--ready' : ''}" href="#lecture-${lecture.number}" data-lecture="${lecture.number}">`,
    `<span class="pm-card-top"><span class="pm-tile" aria-hidden="true">${iconUse(iconKeyFor(lecture.title))}</span><span class="pm-idx">${label}</span></span>`,
    `<span class="pm-ctitle">${esc(lecture.title)}</span>`,
    `<span class="pm-cmeta">${esc(meta)}</span>`,
    `<span class="pm-card-foot">${foot}</span>`,
    '</a></li>'
  ].join('');
}

const pagerLink = (lecture, which) => (lecture
  ? `<a class="pm-pager-${which}" href="#lecture-${lecture.number}" rel="${which === 'prev' ? 'prev' : 'next'}"><span class="pm-pager-label">${which === 'prev' ? 'Previous lecture' : 'Next lecture'}</span><span class="pm-pager-title">${esc(lecture.title)}</span></a>`
  : '<span></span>');

/** A lecture's own view: where it sits, what it covers (and whether its notes are written yet), its questions in order, and the lectures either side of it. */
function detailHtml(lecture, track, total, prev, next) {
  const n = lecture.problems.length;
  const href = lecture.dir ? `/${SDE_DIR}/${esc(track.dir)}/${esc(lecture.dir)}/` : '';
  const page = href ? `<a href="${href}">Open the lecture page</a>` : '';
  const where = [typeof lecture.number === 'number' ? `Lecture ${lecture.number} of ${total}` : 'Not scheduled yet', track.title, dayText(lecture.days)].filter(Boolean).join(' · ');
  const covers = lecture.cover.length ? `<h3>${lecture.written ? 'What it covers' : 'What it will cover'}</h3><ul>${lecture.cover.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : '';
  const pdf = lecture.pdf
    ? ` <a class="pm-pdf" href="${esc(lecture.pdf.href)}" type="application/pdf" target="_blank" rel="noopener noreferrer">Download the study guide</a> <span class="pm-pdf-size">PDF, ${esc(plural(lecture.pdf.pages, 'page'))}</span>`
    : '';
  const notes = lecture.written && href
    ? `<article class="tool-card pm-notes pm-notes--ready"><p class="pm-soon"><span class="pm-chip pm-chip--ready">Ready</span> The notes for this lecture</p>${covers}<p class="pm-notes-foot"><a class="pm-read" href="${href}">Read the notes</a>${pdf}</p><p class="pm-notes-what">Diagrams, code in Python and JavaScript (the Python runs in the page), exercises with answers and a quiz.</p></article>`
    : `<article class="tool-card pm-notes"><p class="pm-soon"><span class="pm-chip pm-chip--soon">Coming soon</span> The notes for this lecture</p>${covers}<p class="pm-notes-foot">The full notes, with diagrams, code you can run and, where it helps, a study guide to download, are being written.${page ? ` ${page}.` : ''}</p></article>`;
  const none = lecture.written
    ? '<p class="pm-none">This lecture sets no practice problems. Its notes have exercises with answers, and point to problems on the site to try.</p>'
    : '<p class="pm-none">This lecture does not set practice problems yet. They are added as its notes are written.</p>';
  return [
    `<section class="pm-detail" id="lecture-${lecture.number}" data-lecture="${lecture.number}"${hueAttr(track.group)} aria-labelledby="h-lecture-${lecture.number}">`,
    '<p class="pm-crumb"><a class="pm-back" href="#lectures">&larr; All lectures</a></p>',
    `<header class="pm-dhead"><span class="pm-tile pm-tile--big" aria-hidden="true">${iconUse(iconKeyFor(lecture.title))}</span><div><p class="pm-eyebrow">${esc(where)}</p><h2 id="h-lecture-${lecture.number}" tabindex="-1">${esc(lecture.title)}</h2></div></header>`,
    notes,
    `<h3 class="pm-qhead">Questions${n ? ` <span class="pm-qcount">${n}</span>` : ''}</h3>`,
    '<p class="pm-filter-note" hidden></p>',
    n ? `<ol class="pm-problems">${lecture.problems.map((e, i) => itemHtml(e, i + 1)).join('\n')}</ol>` : none,
    `<nav class="pm-pager" aria-label="Other lectures">${pagerLink(prev, 'prev')}${pagerLink(next, 'next')}</nav>`,
    '</section>'
  ].join('\n');
}

/** The page's list: totals and filters, then a block for every lecture of each track, in order, and below them each lecture's own view (shown when its block is opened). */
export function problemMapHtml(map, program) {
  if (!map.problems.length) return '';
  const labels = topicLabelsOf();
  const stats = problemMapStats(map, program);
  const order = topicOrderOf(map);
  const option = (value, label) => `<option value="${esc(value)}">${esc(label)}</option>`;
  const select = (id, label, options) => `<label class="pm-field" for="${id}"><span>${esc(label)}</span><select id="${id}" data-filter="${id.replace('pm-', '')}">${options.join('')}</select></label>`;
  const toolbar = [
    '<div class="pm-toolbar" role="search" aria-label="Filter the problems">',
    '<label class="pm-field pm-field--search" for="pm-search"><span>Search</span><input id="pm-search" type="search" placeholder="A title, a word from a description, a company" autocomplete="off"></label>',
    select('pm-topic', 'Topic', [option('', 'All topics'), ...order.map((id) => option(id, labels[id]))]),
    select('pm-status', 'Status', [option('', 'Everything'), option('exists', 'On the site'), option('todo', 'Coming soon')]),
    select('pm-difficulty', 'Difficulty', [option('', 'Any'), ...DIFFICULTIES.map((d) => option(d, d))]),
    select('pm-kind', 'Kind', [option('', 'Any'), ...Object.entries(KINDS).map(([k, v]) => option(k, v))]),
    '<div class="pm-actions"><button type="button" class="tool-btn pm-clear" hidden>Clear the filters</button></div>',
    '</div>',
    `<p class="pm-count-line" id="pm-count" role="status" aria-live="polite">Showing all ${stats.total.toLocaleString('en-US')}</p>`,
    '<p class="pm-empty" id="pm-empty" hidden>No problem matches. Clear a filter, or search for something else.</p>'
  ].join('\n    ');

  // the group a track belongs to, above its name, unless the name already says it ("Problem Solving Foundations 1" in "Problem solving foundations")
  const eyebrow = (t) => (t.group && !normTitle(t.title).startsWith(normTitle(t.group)) ? t.group : '');
  const all = program.tracks.flatMap((t) => t.lectures.map((lecture) => ({ lecture, track: t })));
  const trackHtml = (t) => {
    if (!t.lectures.length) return '';
    const n = t.lectures.reduce((sum, l) => sum + l.problems.length, 0);
    return [
      `<section class="pm-track" id="track-${esc(t.dir)}"${hueAttr(t.group)} aria-labelledby="h-${esc(t.dir)}">`,
      `<header class="pm-track-head"><span class="pm-trackno" aria-hidden="true">${esc(trackNumber(t.dir))}</span>${eyebrow(t) ? `<p class="pm-eyebrow">${esc(eyebrow(t))}</p>` : ''}<h2 id="h-${esc(t.dir)}">${esc(t.title)}</h2>`,
      `<p class="pm-tstats">${esc(plural(t.lectures.length, 'lecture'))} · ${esc(n ? `${plural(n, 'problem')} to solve` : 'no problems yet')}</p></header>`,
      `<ul class="pm-grid">${t.lectures.map((l) => cardHtml(l, two(l.number))).join('\n')}</ul>`,
      '</section>'
    ].join('\n    ');
  };
  const more = { number: 'more', title: 'Waiting for a lecture', days: [], cover: ['Problems no lecture sets yet, to practise any time'], dir: null, problems: program.unscheduled.map((p) => ({ problem: p, day: '', companies: p.companies || [], again: false })) };
  const rest = program.unscheduled.length ? [[
    '<section class="pm-track" id="track-more" aria-labelledby="h-more">',
    '<header class="pm-track-head"><span class="pm-trackno" aria-hidden="true">··</span><p class="pm-eyebrow">Not scheduled yet</p><h2 id="h-more">More problems</h2>',
    `<p class="pm-tstats">${esc(plural(program.unscheduled.length, 'problem'))} no lecture sets yet</p></header>`,
    `<ul class="pm-grid">${cardHtml(more, '··')}</ul>`,
    '</section>'
  ].join('\n    ')] : [];
  const details = all.map(({ lecture, track }, i) => detailHtml(lecture, track, all.length, all[i - 1]?.lecture, all[i + 1]?.lecture));
  if (program.unscheduled.length) details.push(detailHtml(more, { dir: '', title: 'More problems' }, all.length, null, null));
  const totals = `<p class="tool-note pm-totals">${esc(plural(stats.allLectures, 'lecture'))}, in the order of the program${stats.written ? `, ${stats.written.toLocaleString('en-US')} with notes ready` : ''} · ${esc(plural(stats.total, 'problem'))}, ${stats.onSite.toLocaleString('en-US')} on the site now and ${stats.soon.toLocaleString('en-US')} to come</p>`;
  // the parts of the program, each in its own colour, each a link to where it starts: a way down the long page that is also the key to the colours below it
  const parts = [];
  for (const t of program.tracks) {
    if (!t.lectures.length) continue;
    const part = parts.find((p) => p.group === t.group);
    if (part) part.lectures += t.lectures.length;
    else parts.push({ group: t.group, dir: t.dir, lectures: t.lectures.length });
  }
  const jump = parts.length > 1
    ? `<nav class="pm-jump" aria-label="Parts of the program"><ul>${parts.map((p) => `<li><a class="pm-jump-link"${hueAttr(p.group)} href="#track-${esc(p.dir)}"><span>${esc(p.group || 'More')}</span><b>${p.lectures}</b></a></li>`).join('')}</ul></nav>`
    : '';
  return [
    `<div class="pm-overview" id="lectures">`, iconSprite(), totals, jump, toolbar, ...program.tracks.map(trackHtml).filter(Boolean), ...rest, '</div>',
    `<div class="pm-details">${details.join('\n\n')}</div>`
  ].join('\n\n    ');
}
