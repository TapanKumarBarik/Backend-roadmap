import test from 'node:test';
import assert from 'node:assert/strict';
import { byLetter, glossaryHtml, glossaryJsonLd, glossaryProblems, lessonIsWritten, lessonTitle, loadGlossary, slugOf } from './glossaryPage.mjs';

const doc = loadGlossary();

test('the glossary is sound: every term is defined, grouped and linked to a written lesson, and every related term exists', () => {
  assert.deepEqual(glossaryProblems(doc), []);
  assert.ok(doc.terms.length >= 150, 'a glossary a learner can rely on');
  assert.equal(doc.groups.length, 7);
});

test('a broken glossary is named: a missing lesson, a related term that is not there, a definition that is too short, a repeated address', () => {
  const broken = structuredClone(doc);
  broken.terms[0].lesson = 'ml/not-a-lesson/x';
  broken.terms[1].related = ['No such term'];
  broken.terms[2].definition = 'Too short.';
  broken.terms.push({ ...broken.terms[3], term: broken.terms[3].term.toUpperCase() });
  const text = glossaryProblems(broken, lessonIsWritten).join(' | ');
  assert.match(text, /not a written lesson/);
  assert.match(text, /"No such term" is not in the glossary/);
  assert.match(text, /40 to 260 characters/);
  assert.match(text, /listed twice/);
});

test('a term becomes an address fragment', () => {
  assert.equal(slugOf('A/B test'), 'a-b-test');
  assert.equal(slugOf("Bayes' theorem"), 'bayes-theorem');
  assert.equal(slugOf('k-means'), 'k-means');
  assert.equal(new Set(doc.terms.map((t) => slugOf(t.term))).size, doc.terms.length, 'no two terms share a fragment');
});

test('the A to Z order ignores case and groups by first letter', () => {
  const letters = byLetter([{ term: 'zeta' }, { term: 'Alpha' }, { term: 'beta' }, { term: 'Apple' }, { term: '3D' }]);
  assert.deepEqual(letters.map(([l, ts]) => [l, ts.map((t) => t.term)]), [['#', ['3D']], ['A', ['Alpha', 'Apple']], ['B', ['beta']], ['Z', ['zeta']]]);
});

test('a lesson title is the first heading without "Module 04:" in front', () => {
  const lesson = doc.terms.find((t) => t.lesson).lesson;
  const title = lessonTitle(lesson);
  assert.ok(title.length > 5 && !/^(Module|Lesson)\s+\d/i.test(title), title);
});

test('the page has every term as text with its address, a group button for each group, and no raw percent sign left for the build to replace', () => {
  const html = glossaryHtml(doc, 'https://example.test', () => 'A lesson');
  assert.equal((html.match(/<article class="gl-term"/g) || []).length, doc.terms.length);
  assert.equal((html.match(/<button type="button" class="tool-btn" data-group=/g) || []).length, doc.groups.length + 1);
  for (const t of doc.terms) assert.ok(html.includes(`id="t-${slugOf(t.term)}"`), t.term);
  assert.doesNotMatch(html, /%[A-Z_]+%/, 'no placeholder');
  assert.ok(!/<script>[^<]*%/.test(html), 'no percent sign inside a script');
  assert.match(html, /<a class="gl-lesson" href="\/ml\//, 'a lesson link is a real address');
});

test('the structured data lists every term with a description and an address', () => {
  const ld = glossaryJsonLd(doc, 'https://example.test');
  assert.equal(ld['@type'], 'DefinedTermSet');
  assert.equal(ld.hasDefinedTerm.length, doc.terms.length);
  assert.ok(ld.hasDefinedTerm.every((t) => t.description && t.url.startsWith('https://example.test/glossary/#t-')));
});
