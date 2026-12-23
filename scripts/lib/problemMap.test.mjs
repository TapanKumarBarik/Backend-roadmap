import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sharedGuideOf } from './sdeProgram.mjs';
import { config } from './config.mjs';
import { loadProblemMap, loadProgram, loadCodeSlugs, loadQuizSlugs, buildProgram, splitName, publicDescription, validateProblemMap, problemMapHtml, problemMapStats, topicOrderOf, topicLabelsOf } from './problemMap.mjs';

const problem = (over = {}) => ({ slug: 'two-sum', title: 'Two Sum', source_topic: 'Arrays', site_topic: 'arrays-and-hashing', kind: 'code', difficulty: 'Easy', companies: [], description: 'Find two numbers that add up to a target.', needs_more_info: false, existing_slug: null, status: 'todo', ...over });
const map = (...problems) => ({ count: problems.length, problems });
const slugs = new Set(['two-sum', 'lru-cache']);

// a small program: two tracks; the first lecture covers days 2 and 3, the second day 5, the third has no problems. `written`: the lectures whose notes are written ("track/lecture").
const program = (m, written) => buildProgram(m, {
  written,
  byDay: {
    2: [{ name: 'Two Sum [Google, Amazon]', type: 'Code', difficulty: 'Easy' }, { name: 'LRU Cache', type: 'Code', difficulty: 'Hard' }],
    3: [{ name: 'Two Sum', type: 'Code', difficulty: 'Easy' }],
    5: [{ name: 'Big O', type: 'Objective', difficulty: 'Easy' }]
  },
  blueprint: { tracks: [
    { dir: '01-intro', title: 'Intro', group: 'Start here', blurb: 'b', modules: [{ title: 'Hashing', days: [2, 3], cover: ['Hash maps and sets', 'Counting with a map'] }, { title: 'Nothing to solve', days: [4] }] },
    { dir: '02-more', title: 'More', group: 'Later', blurb: 'b', modules: [{ title: 'Complexity', days: [5] }] }
  ] },
  lectureDirs: { '01-intro': ['01-hashing', '02-nothing'], '02-more': ['01-complexity'] }
});
const sample = () => map(problem({ companies: ['Acme'] }), problem({ slug: 'lru-cache', title: 'LRU Cache', status: 'exists', existing_slug: 'lru-cache', difficulty: 'Hard', site_topic: 'caching-and-limits' }), problem({ slug: 'big-o', title: 'Big O', site_topic: 'complexity-analysis', kind: 'quiz' }), problem({ slug: 'loose', title: 'Loose End' }));

test('a day\'s problem is written with the companies that asked it, in square brackets', () => {
  assert.deepEqual(splitName('Good Pair [Google, Facebook, Amazon]'), { name: 'Good Pair', companies: ['Google', 'Facebook', 'Amazon'] });
  assert.deepEqual(splitName('Plain Name'), { name: 'Plain Name', companies: [] });
  assert.deepEqual(splitName('Brackets [in] the middle [Acme]'), { name: 'Brackets [in] the middle', companies: ['Acme'] });
});

test('the program lists each lecture\'s problems in the order its days set them, and says what is left over', () => {
  const m = sample();
  const p = program(m);
  assert.deepEqual(p.tracks.map((t) => t.lectures.map((l) => [l.title, l.dir, l.problems.map((e) => e.problem.slug)])), [
    [['Hashing', '01-hashing', ['two-sum', 'lru-cache', 'two-sum']], ['Nothing to solve', '02-nothing', []]],
    [['Complexity', '01-complexity', ['big-o']]]
  ]);
  const hashing = p.tracks[0].lectures[0].problems;
  assert.deepEqual(hashing.map((e) => e.day), [2, 2, 3], 'each with the day that set it');
  assert.deepEqual(hashing[0].companies, ['Acme', 'Google', 'Amazon'], 'the companies of the map and of the day, once each');
  assert.deepEqual(hashing.map((e) => e.again), [false, false, true], 'Two Sum comes back on day 3');
  assert.deepEqual(p.tracks.flatMap((t) => t.lectures.map((l) => l.number)), [1, 2, 3], 'lectures are numbered across the whole program, with or without problems');
  assert.deepEqual(p.tracks[0].lectures[0].cover, ['Hash maps and sets', 'Counting with a map']);
  assert.deepEqual(p.tracks[0].lectures[1].cover, [], 'a lecture with no cover list has an empty one');
  assert.deepEqual(p.unscheduled.map((x) => x.slug), ['loose'], 'a problem no day sets');
  assert.deepEqual(p.unresolved, []);
  const stray = buildProgram(m, { byDay: { 2: [{ name: 'Not In The Map', type: 'Code', difficulty: 'Easy' }] }, blueprint: { tracks: [{ dir: 'a', title: 'A', modules: [{ title: 'T', days: [2] }] }] } });
  assert.deepEqual(stray.unresolved, ['day 2: Not In The Map']);
});

test('a good map and program have nothing wrong with them, and every kind of mistake is named', () => {
  const m = sample();
  assert.deepEqual(validateProblemMap(m, { codeSlugs: slugs, program: program(m) }), []);
  const bad = (over, text) => assert.match(validateProblemMap(map(problem(over)), { codeSlugs: slugs }).join('\n'), text);
  bad({ slug: 'Two Sum' }, /slug must be lower-case/);
  bad({ kind: 'essay' }, /kind "essay"/);
  bad({ status: 'maybe' }, /status "maybe"/);
  bad({ difficulty: 'Impossible' }, /difficulty "Impossible"/);
  bad({ site_topic: 'basket-weaving' }, /topic "basket-weaving" has no name/);
  bad({ title: ' ' }, /no title/);
  bad({ status: 'exists' }, /no existing_slug/);
  bad({ status: 'exists', existing_slug: 'nope' }, /not a code problem of the site/);
  bad({ status: 'exists', existing_slug: 'two-sum', kind: 'quiz' }, /missing quiz set/);
  bad({ existing_slug: 'two-sum' }, /has an existing_slug but its status is "todo"/);
  assert.match(validateProblemMap(map(problem(), problem()), { codeSlugs: slugs }).join('\n'), /used twice/);
  assert.match(validateProblemMap({ count: 5, problems: [problem()] }, { codeSlugs: slugs }).join('\n'), /count says 5, the list has 1/);
  assert.deepEqual(validateProblemMap({ problems: [] }, { codeSlugs: slugs }), ['the map has no problems']);
  const orphan = buildProgram(m, { byDay: { 2: [{ name: 'Not In The Map' }] }, blueprint: { tracks: [{ dir: 'a', title: 'A', modules: [{ title: 'T', days: [2] }] }] }, lectureDirs: { a: [] } });
  const said = validateProblemMap(m, { codeSlugs: slugs, program: orphan }).join('\n');
  assert.match(said, /a day sets a problem the map does not have: day 2: Not In The Map/);
  assert.match(said, /track "A" has 1 lectures in the blueprint and 0 pages in content\/sde-program\/a\//);
});

test('the real map, days and blueprint agree with each other and with the site: every day\'s problem is in the map, every lecture has its page, every "on the site" problem is a page', () => {
  const real = loadProblemMap();
  assert.ok(real.problems.length > 100, 'the file is there');
  const p = buildProgram(real, loadProgram());
  assert.deepEqual(validateProblemMap(real, { codeSlugs: loadCodeSlugs(), quizSlugs: loadQuizSlugs(), program: p }), []);
  assert.ok(problemMapStats(real, p).lectures > 50, 'many lectures have problems');
  const all = p.tracks.flatMap((t) => t.lectures);
  assert.deepEqual(all.map((l) => l.number), all.map((_, i) => i + 1), 'numbered 1, 2, 3 ... with no gap');
  assert.ok(all.length > problemMapStats(real, p).lectures, 'the lectures without problems are in the program too');
});

test('the page has a block for every lecture in order, a view for each with its questions, links only the problems on the site, and escapes everything', () => {
  const m = sample();
  m.problems[3].title = 'Loose <End> & "more"'; // the one no day sets, listed at the end
  m.problems[3].description = 'A "quoted" <b>bold</b> one.';
  const html = problemMapHtml(m, program(m));
  assert.equal((html.match(/<a class="pm-card/g) || []).length, 4, 'a block for each of the three lectures, empty or not, and for the problems no lecture sets');
  assert.equal((html.match(/<section class="pm-detail"/g) || []).length, 4, 'and a view for each');
  assert.equal((html.match(/<section class="pm-track"/g) || []).length, 3, 'two tracks, and the problems still to schedule');
  const at = (title) => html.indexOf(`<span class="pm-ctitle">${title}</span>`);
  assert.ok(at('Hashing') > 0 && at('Hashing') < at('Nothing to solve') && at('Nothing to solve') < at('Complexity') && at('Complexity') < at('Waiting for a lecture'), 'in the order of the program');
  assert.match(html, /<span class="pm-idx">01<\/span>[\s\S]*<span class="pm-idx">02<\/span>[\s\S]*<span class="pm-idx">03<\/span>/, 'numbered in sequence, a lecture with no problems too');
  assert.match(html, /<a class="pm-card" href="#lecture-1" data-lecture="1">/);
  assert.match(html, /<a class="pm-card pm-card--empty" href="#lecture-2" data-lecture="2">/, 'a lecture with no problems is a quiet block');
  assert.match(html, /<span class="pm-cmeta">Days 2 to 3 · 3 problems<\/span>/);
  assert.match(html, /<span class="pm-cmeta">Day 4 · No problems yet<\/span>/);
  assert.match(html, /<span class="pm-chip pm-chip--site">1 on the site<\/span>/);
  assert.match(html, /<span class="pm-chip pm-chip--soon">Notes coming soon<\/span>/);
  assert.match(html, /<use href="#pmi-hash"\/>/, 'each block draws the icon its title earns');
  assert.match(html, /<symbol id="pmi-hash" viewBox="0 0 24 24">/, 'from a sprite the page defines once');
  const hashing = html.slice(html.indexOf('<section class="pm-detail" id="lecture-1"'), html.indexOf('<section class="pm-detail" id="lecture-2"'));
  assert.match(hashing, /Lecture 1 of 3 · Intro · Days 2 to 3/);
  assert.match(hashing, /<li>Hash maps and sets<\/li><li>Counting with a map<\/li>/, 'what the lecture will cover');
  assert.match(hashing, /Coming soon<\/span> The notes for this lecture/);
  assert.match(hashing, /<a href="\/sde-program\/01-intro\/01-hashing\/">Open the lecture page<\/a>/);
  assert.match(hashing, /<h3 class="pm-qhead">Questions <span class="pm-qcount">3<\/span><\/h3>/);
  assert.match(hashing, /<a class="pm-pager-next" href="#lecture-2" rel="next">/);
  assert.doesNotMatch(hashing, /pm-pager-prev/, 'the first lecture has no previous one');
  const nothing = html.slice(html.indexOf('<section class="pm-detail" id="lecture-2"'), html.indexOf('<section class="pm-detail" id="lecture-3"'));
  assert.match(nothing, /This lecture does not set practice problems yet/);
  assert.match(nothing, /<a class="pm-pager-prev" href="#lecture-1" rel="prev">[\s\S]*<a class="pm-pager-next" href="#lecture-3" rel="next">/);
  assert.match(html, /<section class="pm-detail" id="lecture-more"/, 'and the problems no lecture sets have a view');
  assert.match(html, /<a class="pm-title" href="\/practice\/code\/lru-cache\/">LRU Cache<\/a>/);
  assert.equal((html.match(/<a class="pm-title"/g) || []).length, 1, 'only the problem on the site is a link');
  assert.match(html, /Loose &lt;End&gt; &amp; &quot;more&quot;/);
  assert.doesNotMatch(html, /<b>bold<\/b>|<End>/, 'nothing from the map becomes markup');
  assert.match(html, /Day 2 · Asked at Acme, Google, Amazon/);
  assert.match(html, /Day 3 · Comes back from an earlier day/);
  assert.match(html, /3 lectures, in the order of the program · 4 problems, 1 on the site now and 3 to come/);
  assert.match(html, /<option value="complexity-analysis">Complexity analysis<\/option>/);
  assert.equal(problemMapHtml({ problems: [] }, { tracks: [], unscheduled: [] }), '');
});

test('the topic order and names, and the totals', () => {
  const m = map(problem({ site_topic: 'system-design' }), problem({ slug: 'a', site_topic: 'python-fundamentals' }));
  assert.deepEqual(topicOrderOf(m), ['python-fundamentals', 'system-design']);
  assert.equal(topicLabelsOf()['arrays-and-hashing'], 'Arrays & hashing');
  assert.deepEqual(problemMapStats(m), { total: 2, onSite: 0, soon: 2, topics: 2, allLectures: 0, written: 0, lectures: 0, entries: 0 });
});

test('a lecture whose notes are written says so: its block, its view (with a link to read them) and the totals; the others still say coming soon', () => {
  const m = sample();
  const p = program(m, new Set(['01-intro/01-hashing', '01-intro/02-nothing', '02-more/not-a-lecture']));
  assert.deepEqual(p.tracks.flatMap((t) => t.lectures).map((l) => l.written), [true, true, false], 'only the lectures named, by track and folder');
  const html = problemMapHtml(m, p);
  assert.match(html, /<a class="pm-card pm-card--ready" href="#lecture-1" data-lecture="1">/);
  assert.match(html, /<a class="pm-card pm-card--ready" href="#lecture-2" data-lecture="2">/, 'a written lecture with no problems is not a quiet block');
  assert.match(html, /<a class="pm-card" href="#lecture-3" data-lecture="3">/);
  assert.match(html, /<span class="pm-cmeta">Day 4 · Exercises in the notes<\/span>/);
  assert.equal((html.match(/<span class="pm-chip pm-chip--ready">Notes ready<\/span>/g) || []).length, 2);
  assert.doesNotMatch(html, /Notes coming soon/);
  const view = (n) => html.slice(html.indexOf(`<section class="pm-detail" id="lecture-${n}"`), html.indexOf('</section>', html.indexOf(`<section class="pm-detail" id="lecture-${n}"`)));
  assert.match(view(1), /<span class="pm-chip pm-chip--ready">Ready<\/span> The notes for this lecture/);
  assert.match(view(1), /<h3>What it covers<\/h3>/);
  assert.match(view(1), /<a class="pm-read" href="\/sde-program\/01-intro\/01-hashing\/">Read the notes<\/a>/);
  assert.doesNotMatch(view(1), /Coming soon<\/span> The notes/, 'the notes are not "coming soon" (a problem still to come keeps its own chip)');
  assert.match(view(2), /This lecture sets no practice problems\. Its notes have exercises/);
  assert.match(view(3), /Coming soon<\/span> The notes for this lecture/);
  assert.match(html, /3 lectures, in the order of the program, 2 with notes ready · 4 problems/);
});

test('loadProgram finds the written lectures: a lecture page without the "not written yet" marker', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sde-'));
  const blueprintFile = path.join(root, 'blueprint.json');
  fs.writeFileSync(blueprintFile, JSON.stringify({ tracks: [{ dir: '01-a', title: 'A', modules: [{ title: 'One', days: [1] }, { title: 'Two', days: [2] }, { title: 'Three', days: [3] }] }] }));
  const page = (dir, text) => { fs.mkdirSync(path.join(root, 'sde', '01-a', dir), { recursive: true }); if (text !== null) fs.writeFileSync(path.join(root, 'sde', '01-a', dir, 'README.md'), text); };
  page('01-one', '# One\n\nThe notes.\n');
  page('02-two', `# Two\n\n*Content for this module ${config.content.placeholderMarker}.*\n`);
  page('03-three', null); // a folder with no page yet
  const pdfManifestFile = path.join(root, 'manifest.json');
  fs.writeFileSync(pdfManifestFile, JSON.stringify({ lectures: { '01-a/01-one': { file: 'notes/sde-program/01-a/01-one.pdf', pages: 12 }, '01-a/02-two': { file: 'notes/sde-program/01-a/02-two.pdf', pages: 3 } } }));
  const loaded = loadProgram({ byDayFile: path.join(root, 'none.json'), blueprintFile, sdeRoot: path.join(root, 'sde'), pdfManifestFile });
  assert.deepEqual([...loaded.written], ['01-a/01-one']);
  const lectures = buildProgram(map(problem()), loaded).tracks[0].lectures;
  assert.deepEqual(lectures.map((l) => l.written), [true, false, false]);
  assert.deepEqual(lectures.map((l) => l.pdf), [{ href: '/notes/sde-program/01-a/01-one.pdf', pages: 12 }, null, null], 'a PDF is offered only for a written lecture');
  fs.rmSync(root, { recursive: true, force: true });
});

test('a written lecture with a PDF offers it in its view, opening in a new tab; one without a PDF offers none', () => {
  const m = sample();
  const p = buildProgram(m, {
    written: new Set(['01-intro/01-hashing', '01-intro/02-nothing']),
    pdfs: { '01-intro/01-hashing': { href: '/notes/sde-program/01-intro/01-hashing.pdf', pages: 1 } },
    byDay: {}, blueprint: { tracks: [{ dir: '01-intro', title: 'Intro', modules: [{ title: 'Hashing', days: [] }, { title: 'Nothing', days: [] }] }] },
    lectureDirs: { '01-intro': ['01-hashing', '02-nothing'] }
  });
  const html = problemMapHtml(m, p);
  const view = (n) => html.slice(html.indexOf(`<section class="pm-detail" id="lecture-${n}"`), html.indexOf('</section>', html.indexOf(`<section class="pm-detail" id="lecture-${n}"`)));
  assert.match(view(1), /<a class="pm-pdf" href="\/notes\/sde-program\/01-intro\/01-hashing\.pdf" type="application\/pdf" target="_blank" rel="noopener noreferrer">Download the study guide<\/a> <span class="pm-pdf-size">PDF, 1 page<\/span>/);
  assert.doesNotMatch(view(2), /pm-pdf/);
  assert.match(view(2), /<a class="pm-read" href="\/sde-program\/01-intro\/02-nothing\/">Read the notes<\/a>/);
});

test("the notes the map's keepers write to themselves do not reach the page, and nothing else in a description is touched", () => {
  const d = (description, kind = 'code') => publicDescription({ description, kind });
  assert.equal(d('Objective DBMS question; exact question not visible.', 'quiz'), 'Objective DBMS question.');
  assert.equal(d('Objective question on decision trees (splitting criteria such as entropy). The exact question text is not visible in the list.', 'quiz'), 'Objective question on decision trees (splitting criteria such as entropy).');
  assert.equal(d("Objective probability question (likely Bayes' theorem applied to a detection scenario).", "quiz"), "Objective probability question.");
  assert.equal(d('Validate a phone directory, likely checking that no number is a prefix of another (trie).'), 'Validate a phone directory, checking that no number is a prefix of another (trie).');
  assert.equal(d('Need more info: only the title is visible.', 'quiz'), 'A quiz question. The full question is being written.');
  assert.equal(d('', 'design'), 'A design exercise. The full brief is being written.');
  const untouched = 'Rearrange the array into a wave form a1 >= a2 <= a3 >= a4 ..., lexicographically smallest.';
  assert.equal(d(untouched), untouched, 'an ellipsis and its spacing stay as written');
  const real = loadProblemMap();
  const left = real.problems.filter((p) => /not visible|only the title|more info|\(likely/i.test(publicDescription(p))).map((p) => p.title);
  assert.deepEqual(left, [], 'no description of the real map shows a working note');
});

test("a track's group is shown above its name only when the name does not already say it", () => {
  const m = sample();
  const html = problemMapHtml(m, program(m));
  assert.match(html, /<p class="pm-eyebrow">Start here<\/p><h2 id="h-01-intro">Intro<\/h2>/);
  const same = buildProgram(m, { byDay: { 2: [{ name: 'Two Sum' }] }, blueprint: { tracks: [{ dir: 'a', title: 'Advanced DSA 1', group: 'Advanced DSA', modules: [{ title: 'T', days: [2] }] }] }, lectureDirs: { a: ['01-t'] } });
  assert.doesNotMatch(problemMapHtml(m, same), /pm-eyebrow">Advanced DSA</);
});

test('shared workbooks must name a lecture in the same track', () => {
  const note = '> **Shared workbook** [OS](/notes/sde-program/08-cs/08-os.pdf)';
  assert.equal(sharedGuideOf(note,'08-cs'), '08-cs/08-os');
  assert.equal(sharedGuideOf(note,'07-dsa'), null);
  assert.equal(sharedGuideOf(note.replace('08-os','../08-os'),'08-cs'), null);
  assert.equal(sharedGuideOf(note.replace('Shared workbook','PDF'),'08-cs'), null);
});

test('quiz assignments open a validated quiz set rather than the code runner', () => {
  const m = sample();
  Object.assign(m.problems[2], { status: 'exists', existing_slug: 'order-of-growth' });
  assert.deepEqual(validateProblemMap(m, { codeSlugs: slugs, quizSlugs: new Set(['order-of-growth']) }), []);
  const html = problemMapHtml(m, program(m));
  assert.ok(html.includes('href="/practice/quiz/order-of-growth/"'));
  assert.ok(!html.includes('href="/practice/code/order-of-growth/"'));
});
