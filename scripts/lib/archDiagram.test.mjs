import test from 'node:test';
import assert from 'node:assert/strict';
import { describeDiagram, renderDiagram } from './archDiagram.mjs';

const spec = {
  columns: [['browser'], ['api', 'worker'], ['db']],
  nodes: {
    browser: { label: 'Browser', kind: 'client' },
    api: { label: 'API servers', sub: 'rate limit', kind: 'service' },
    worker: { label: 'Worker', kind: 'service' },
    db: { label: 'PostgreSQL', kind: 'store' }
  },
  edges: [['browser', 'api', 'POST /links'], ['api', 'db', '', { both: true }], ['api', 'worker', 'job']]
};
const meta = { id: 'd1', title: 'A tiny system', description: 'A browser calls the API, which uses a database.' };

test('a diagram has a box for each name in its columns, an arrow for each edge, and a title and description for a screen reader', () => {
  const svg = renderDiagram(spec, meta);
  assert.equal((svg.match(/class="ad-node"/g) || []).length, 4);
  assert.equal((svg.match(/class="ad-edge"/g) || []).length, 3);
  assert.match(svg, /<title id="d1-t">A tiny system<\/title><desc id="d1-d">A browser calls the API, which uses a database\.<\/desc>/);
  assert.match(svg, /role="img" aria-labelledby="d1-t d1-d"/);
  assert.match(svg, /marker-start="url\(#d1-arrow-back\)"/, 'a two-way arrow has a head at each end');
  assert.match(svg, /POST \/links/);
});

test('boxes in a column are spread down it and the columns run left to right, so no box overlaps another', () => {
  const svg = renderDiagram(spec, meta);
  const boxes = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="(\d+)" height="(\d+)"/g)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] }));
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'two boxes overlap');
  }
  assert.ok(boxes[0].x < boxes[1].x && boxes[1].x < boxes[3].x);
});

test('an arrow to a box that is not in a column is an error, and text with markup in it is escaped', () => {
  assert.throws(() => renderDiagram({ ...spec, edges: [['browser', 'nowhere']] }, meta), /not in a column/);
  assert.throws(() => renderDiagram({ ...spec, columns: [['ghost']] }, meta), /no box called "ghost"/);
  const svg = renderDiagram({ ...spec, nodes: { ...spec.nodes, browser: { label: '<b>100%</b>', kind: 'client' } } }, meta);
  assert.ok(!svg.includes('<b>') && !/%/.test(svg.replace(/%/g, '')) && svg.includes('&lt;b&gt;100&#37;'));
});

test('the same diagram in words: one sentence for each arrow', () => {
  assert.deepEqual(describeDiagram(spec), ['Browser talks to API servers (POST /links).', 'API servers and PostgreSQL talk both ways.', 'API servers talks to Worker (job).']);
});
