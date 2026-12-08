import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProblemMap, loadProgram, loadCodeSlugs, buildProgram, splitName, publicDescription, validateProblemMap, problemMapHtml, problemMapStats, topicOrderOf, topicLabelsOf } from './problemMap.mjs';

const problem = (over = {}) => ({ slug: 'two-sum', title: 'Two Sum', source_topic: 'Arrays', site_topic: 'arrays-and-hashing', kind: 'code', difficulty: 'Easy', companies: [], description: 'Find two numbers that add up to a target.', needs_more_info: false, existing_slug: null, status: 'todo', ...over });
const map = (...problems) => ({ count: problems.length, problems });
const slugs = new Set(['two-sum', 'lru-cache']);

// a small program: two tracks; the first lecture covers days 2 and 3, the second day 5, the third has no problems
const program = (m) => buildProgram(m, {
  byDay: {
    2: [{ name: 'Two Sum [Google, Amazon]', type: 'Code', difficulty: 'Easy' }, { name: 'LRU Cache', type: 'Code', difficulty: 'Hard' }],
    3: [{ name: 'Two Sum', type: 'Code', difficulty: 'Easy' }],
    5: [{ name: 'Big O', type: 'Objective', difficulty: 'Easy' }]
  },
  blueprint: { tracks: [
    { dir: '01-intro', title: 'Intro', group: 'Start here', blurb: 'b', modules: [{ title: 'Hashing', days: [2, 3] }, { title: 'Nothing to solve', days: [4] }] },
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
  bad({ status: 'exists', existing_slug: 'two-sum', kind: 'quiz' }, /only a coding problem has a page/);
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
  assert.deepEqual(validateProblemMap(real, { codeSlugs: loadCodeSlugs(), program: p }), []);
  assert.ok(problemMapStats(real, p).lectures > 50, 'many lectures have problems');
});

test('the page lists the lectures in order with their problems, links only the ones on the site, and escapes everything', () => {
  const m = sample();
  m.problems[3].title = 'Loose <End> & "more"'; // the one no day sets, listed at the end
  m.problems[3].description = 'A "quoted" <b>bold</b> one.';
  const html = problemMapHtml(m, program(m));
  assert.equal((html.match(/<details class="pm-mod"/g) || []).length, 3, 'two lectures with problems, and the one no lecture sets');
  assert.equal((html.match(/<section class="pm-track"/g) || []).length, 3, 'two tracks, and the problems still to schedule');
  assert.ok(!html.includes('Nothing to solve'), 'a lecture with no problems is not listed');
  const at = (title) => html.indexOf(`<span class="pm-mtitle">${title}</span>`);
  assert.ok(at('Hashing') > 0 && at('Hashing') < at('Complexity') && at('Complexity') < at('Waiting for a lecture'), 'in the order of the program');
  assert.match(html, /<span class="pm-idx" aria-hidden="true">01<\/span>[\s\S]*<span class="pm-idx" aria-hidden="true">02<\/span>/, 'lectures are numbered in sequence');
  assert.match(html, /<span class="pm-code">Days 2 to 3 · 1 on the site<\/span>/);
  assert.match(html, /<a class="pm-title" href="\/practice\/code\/lru-cache\/">LRU Cache<\/a>/);
  assert.equal((html.match(/<a class="pm-title"/g) || []).length, 1, 'only the problem on the site is a link');
  assert.match(html, /<a href="\/sde-program\/01-intro\/01-hashing\/">The lecture page<\/a>/);
  assert.match(html, /Loose &lt;End&gt; &amp; &quot;more&quot;/);
  assert.doesNotMatch(html, /<b>bold<\/b>|<End>/, 'nothing from the map becomes markup');
  assert.match(html, /Day 2 · Asked at Acme, Google, Amazon/);
  assert.match(html, /Day 3 · Comes back from an earlier day/);
  assert.match(html, /4 problems in 2 lectures, in the order of the program · 1 problem on the site now · 3 problems to come/);
  assert.match(html, /<option value="complexity-analysis">Complexity analysis<\/option>/);
  assert.equal(problemMapHtml({ problems: [] }, { tracks: [], unscheduled: [] }), '');
});

test('the topic order and names, and the totals', () => {
  const m = map(problem({ site_topic: 'system-design' }), problem({ slug: 'a', site_topic: 'python-fundamentals' }));
  assert.deepEqual(topicOrderOf(m), ['python-fundamentals', 'system-design']);
  assert.equal(topicLabelsOf()['arrays-and-hashing'], 'Arrays & hashing');
  assert.deepEqual(problemMapStats(m), { total: 2, onSite: 0, soon: 2, topics: 2, lectures: 0, entries: 0 });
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
