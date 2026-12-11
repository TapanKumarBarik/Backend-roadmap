import test from 'node:test';
import assert from 'node:assert/strict';
import { conceptMapHtml, layout, lessonIsWritten, loadConceptMap } from './conceptMapPage.mjs';
import { loadProjects } from './projectsPage.mjs';

const map = loadConceptMap();

test('every concept has a box inside its group\'s box, and no two concepts overlap', () => {
  const lay = layout(map);
  const box = new Map(lay.boxes.map((b) => [b.id, b]));
  const placed = map.nodes.map((n) => ({ n, p: lay.pills[n.id] }));
  for (const { n, p } of placed) {
    const b = box.get(n.group);
    assert.ok(p.x >= b.x && p.x + p.w <= b.x + b.w && p.y >= b.y && p.y + p.h <= b.y + b.h, `${n.id} is outside its group's box`);
  }
  for (const [i, a] of placed.entries()) {
    for (const { n, p: q } of placed.slice(i + 1)) {
      assert.ok(a.p.x + a.p.w <= q.x || q.x + q.w <= a.p.x || a.p.y + a.p.h <= q.y || q.y + q.h <= a.p.y, `${a.n.id} and ${n.id} overlap`);
    }
  }
  assert.ok(lay.width === 1120 && lay.height > 300 && lay.height < 600);
});

test('the page has a pill for each concept, a line for each connection, a card for each concept in words and no raw percent sign', () => {
  const html = conceptMapHtml(map, 'https://example.org', loadProjects());
  assert.equal((html.match(/class="cm-node"/g) || []).length, map.nodes.length);
  assert.equal((html.match(/class="cm-edge" data-kind/g) || []).length, map.edges.length);
  assert.equal((html.match(/<article class="cm-item"/g) || []).length, map.nodes.length);
  assert.equal((html.match(/class="cm-build-card"/g) || []).length, 4, 'the four pictures of what to build');
  assert.ok(!/%/.test(html), 'a raw % would be read as a placeholder by the build');
  const data = JSON.parse(/<script type="application\/json" id="cm-data">(.*?)<\/script>/s.exec(html)[1]);
  assert.equal(data.nodes.length, map.nodes.length);
  assert.ok(data.nodes.every((n) => /^\/backend\/.+\/$/.test(n.url)), 'each concept links to its lesson page');
});

test('a lesson that does not exist, or is only a placeholder, is not written', () => {
  assert.equal(lessonIsWritten('backend/01-request-response-fundamentals/01-http-protocol-basics'), true);
  assert.equal(lessonIsWritten('backend/nowhere/at-all'), false);
});
