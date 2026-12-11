import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonTitle, loadProjects, projectProblems, projectsHtml } from './projectsPage.mjs';

const doc = loadProjects();

test('the four projects are sound: every lesson is written, every diagram can be drawn, each has at least four checks', () => {
  assert.deepEqual(projectProblems(doc), []);
  assert.deepEqual(doc.projects.map((p) => p.id), ['url-shortener', 'ecommerce-backend', 'chat-application', 'multi-tenant-saas']);
});

test('a mistake in the file is named: a lesson that is missing, a box that is not in a column, too few checks', () => {
  assert.match(projectProblems(doc, () => false).join(), /is not a written lesson/);
  const broken = structuredClone(doc);
  broken.projects[0].diagram.edges.push(['users', 'nowhere']);
  broken.projects[1].done = ['one only'];
  const text = projectProblems(broken).join(' | ');
  assert.match(text, /not in a column/);
  assert.match(text, /at least four checks/);
});

test('the page has a section, a drawing, a build order and its checks for each project, and each step links to the lesson\'s page', () => {
  const html = projectsHtml(doc, 'https://example.org');
  assert.equal((html.match(/<section class="pj"/g) || []).length, 4);
  assert.equal((html.match(/<svg class="ad"/g) || []).length, 4);
  assert.equal((html.match(/<ol class="pj-steps">/g) || []).length, 4);
  assert.ok(!/%/.test(html.replace(/&#37;/g, '')), 'no raw % in the page');
  const links = [...html.matchAll(/<span class="pj-read">Read: (.*?)<\/span>/g)].flatMap((m) => [...m[1].matchAll(/href="([^"]+)"/g)].map((l) => l[1]));
  assert.ok(links.length >= 30 && links.every((l) => /^\/backend\/.+\/$/.test(l)));
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
  assert.equal(ld['@graph'].length, 4);
  assert.equal(ld['@graph'][0]['@type'], 'HowTo');
  assert.equal(ld['@graph'][0].step.length, doc.projects[0].steps.length);
});

test('a lesson is named by its first heading without the "Module 03:" in front', () => {
  assert.equal(lessonTitle('backend/01-request-response-fundamentals/02-http-headers-deep-dive'), 'HTTP Headers Deep Dive');
});
