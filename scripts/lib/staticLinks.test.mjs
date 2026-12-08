// A link that leaves the site, or opens a PDF, opens in a new tab: the reader keeps the page they were on (a book of a hundred pages, a source, a video). The lessons do it in
// lib/markdown/rewriteLinks.js; this holds the pages of their own (webapp/**/index.html, and the list the study-packs page is built with) to the same rule, with
// rel="noopener noreferrer" so the page that opens does not get a handle on this one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.mjs';
import { studyPacksHtml, loadStudyPacks } from './studyPacks.mjs';

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'src' || e.name === 'notes' ? [] : htmlFiles(path.join(dir, e.name));
    return e.name.endsWith('.html') ? [path.join(dir, e.name)] : [];
  });
}

/** The anchors of `html` that leave the site or open a PDF and do not open in a new tab with rel="noopener". */
export function linksThatStayInTheTab(html) {
  return (html.match(/<a\s[^>]*>/g) || []).filter((tag) => {
    const leaves = /href="https?:\/\//i.test(tag) || /type="application\/pdf"/i.test(tag) || /href="[^"]*\.pdf"/i.test(tag);
    return leaves && !(/\starget="_blank"/i.test(tag) && /\srel="[^"]*noopener/i.test(tag));
  });
}

test('the check finds a link that would stay in the tab, and accepts one that opens a new tab', () => {
  assert.equal(linksThatStayInTheTab('<a href="https://example.com/x">x</a>').length, 1);
  assert.equal(linksThatStayInTheTab('<a href="/notes/a.pdf" type="application/pdf">pdf</a>').length, 1);
  assert.equal(linksThatStayInTheTab('<a href="https://example.com/x" target="_blank">x</a>').length, 1, 'a new tab without rel="noopener" is not enough');
  assert.equal(linksThatStayInTheTab('<a href="https://example.com/x" target="_blank" rel="noopener noreferrer">x</a>').length, 0);
  assert.equal(linksThatStayInTheTab('<a href="/practice/">inside the site</a><a href="mailto:a@b.c">mail</a>').length, 0, 'a link inside the site, or a mailto:, is left alone');
});

test('every page of its own opens a link that leaves the site, or a PDF, in a new tab', () => {
  const problems = [];
  for (const file of htmlFiles(path.join(ROOT, 'webapp'))) {
    for (const tag of linksThatStayInTheTab(fs.readFileSync(file, 'utf8'))) problems.push(`${path.relative(ROOT, file)}: ${tag.slice(0, 120)}`);
  }
  assert.deepEqual(problems, [], 'add target="_blank" rel="noopener noreferrer" to these');
});

test('the list the study-packs page is built with opens every PDF in a new tab', () => {
  const html = studyPacksHtml(loadStudyPacks());
  assert.ok((html.match(/type="application\/pdf"/g) || []).length > 0, 'the list has PDF links');
  assert.deepEqual(linksThatStayInTheTab(html), []);
});
