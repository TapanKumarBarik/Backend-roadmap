import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lessonLink, resolvePath } from './rewriteLinks.js';

const lesson = 'lld/01-classes-objects-and-oop-building-blocks';
const files = new Set(['lld/02-oop-foundations-and-uml/README.md']);
const dirs = { 'lld/02-oop-foundations-and-uml': 'lld/02-oop-foundations-and-uml/README.md' };
const link = (href, base = lesson) => lessonLink(href, base, files, dirs);

test('a link that starts with "/" is an address on this site, not a path inside the lesson folder', () => {
  // Before 2026-12-08 these became /lld/01-.../notes/... and /lld/01-.../tools/..., which are 404s.
  assert.equal(link('/tools/lld-studio/').href, '/tools/lld-studio/');
  assert.equal(link('/practice/problem-map/#day-3').href, '/practice/problem-map/#day-3');
  assert.equal(link('/notes/lld-study-pack/oop-complete-guide.pdf').href, '/notes/lld-study-pack/oop-complete-guide.pdf');
});

test('a PDF opens in a new tab, wherever it is', () => {
  for (const href of ['/notes/sde-program/01-introduction/01-x.pdf', '../notes/guide.PDF', '/notes/a.pdf?v=2']) {
    const out = link(href);
    assert.equal(out.newTab, true, href);
    assert.equal(out.rel, 'noopener noreferrer', href);
  }
  assert.equal(link('/tools/lld-studio/').newTab, undefined, 'a page of the site stays in the same tab');
});

test('another site opens in a new tab; a heading on the same page is left alone', () => {
  assert.deepEqual(link('https://docs.python.org/3/library/abc.html'), { href: 'https://docs.python.org/3/library/abc.html', newTab: true, rel: 'noopener' });
  assert.equal(link('mailto:someone@example.com').newTab, true);
  assert.equal(link('#glossary'), null);
});

test('a relative link to a lesson becomes its route, both as a file and as a folder', () => {
  const asFile = link('../02-oop-foundations-and-uml/README.md#uml');
  assert.equal(asFile.path, 'lld/02-oop-foundations-and-uml/README.md');
  assert.equal(asFile.heading, 'uml');
  assert.equal(link('../02-oop-foundations-and-uml/').path, 'lld/02-oop-foundations-and-uml/README.md');
  assert.equal(link('/lld/02-oop-foundations-and-uml/').path, 'lld/02-oop-foundations-and-uml/README.md', 'site-absolute too');
});

test('a relative link to something that is not a lesson resolves against the lesson folder', () => {
  assert.equal(link('images/class.png').href, '/lld/01-classes-objects-and-oop-building-blocks/images/class.png');
  assert.equal(resolvePath('a/b', '../c/./d'), 'a/c/d');
});
