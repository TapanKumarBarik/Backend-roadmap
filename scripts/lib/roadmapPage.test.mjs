import test from 'node:test';
import assert from 'node:assert/strict';
import { knownAddress, loadRoadmap, roadmapHtml, roadmapProblems } from './roadmapPage.mjs';

const doc = loadRoadmap();

test('the roadmap is sound: every status is known, every live item links to a page of the site', () => {
  assert.deepEqual(roadmapProblems(doc), []);
  assert.equal(doc.releases.length, 4);
});

test('an item that says it is live but links to nothing, or to a page that is not there, is named', () => {
  const broken = structuredClone(doc);
  broken.releases[0].items[0].link = undefined;
  broken.releases[0].items[1].link = '/not-a-page/';
  broken.releases[1].items[0].status = 'done';
  const text = roadmapProblems(broken).join(' | ');
  assert.match(text, /says it is live but links to nothing/);
  assert.match(text, /not a page of the site/);
  assert.match(text, /status "done"/);
});

test('the addresses a roadmap may link to', () => {
  for (const url of ['/', '/#__me', '/projects/', '/concept-map/', '/practice/mock/', '/tools/lld-studio/', '/privacy']) assert.ok(knownAddress(url), url);
  assert.ok(!knownAddress('/nowhere/'));
});

test('the page counts what is live and marks each item in words, not only in colour', () => {
  const html = roadmapHtml(doc);
  const items = doc.releases.flatMap((r) => r.items);
  const live = items.filter((i) => i.status === 'live').length;
  assert.match(html, new RegExp(`<strong>${live} of ${items.length}</strong> items are live`));
  assert.equal((html.match(/class="rm-status">Live</g) || []).length, live);
  assert.equal((html.match(/class="rm-status">Not started</g) || []).length, items.length - live);
});
