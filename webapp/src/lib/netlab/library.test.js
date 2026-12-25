import test from 'node:test';
import assert from 'node:assert/strict';
import { CATS, CHECKS, KEYWORDS, LABS } from '../../config/labCatalog.js';
import { preview } from '../../tools/labPreviews.js';
import { matchesLab, resumeLab } from './library.js';

test('every lab has a preview, three distinct experiments and an answer with feedback', () => {
  assert.equal(new Set(LABS.map((lab) => lab.id)).size, LABS.length);
  for (const { id, cat, try: steps } of LABS) {
    assert.ok(CATS[cat] && KEYWORDS[id], id);
    assert.match(preview(id), /^<svg .*<\/svg>$/);
    assert.equal(steps.length, 3);
    assert.equal(new Set(steps.map(([goal]) => goal)).size, 3);
    for (const [goal, hint] of steps) assert.ok(goal && hint, id);
    const [question, options, answer, feedback] = CHECKS[id];
    assert.ok(question && feedback && options.length >= 2 && options[answer], id);
    assert.equal(new Set(options).size, options.length);
  }
});

test('search combines words with saved and progress filters', () => {
  const item = { id: 'kafka', text: 'kafka consumer lag', saved: true, completed: 2, total: 3 };
  const filters = { query: '  LAG  kafka ', savedOnly: true, status: 'active' };
  assert.equal(matchesLab(item, filters), true);
  assert.equal(matchesLab({ ...item, saved: false }, filters), false);
  assert.equal(matchesLab(item, { ...filters, query: 'redis lag' }), false);
  for (const [completed, status] of [[0, 'new'], [2, 'active'], [3, 'done']]) {
    for (const selected of ['new', 'active', 'done']) {
      assert.equal(matchesLab({ ...item, completed }, { ...filters, status: selected }), selected === status);
    }
  }
});

test('resume prefers the last edited unfinished lab, skipping untouched and finished labs', () => {
  const items = [0, 3, 2, 1].map((completed, id) => ({ id, completed, total: 3 }));
  assert.equal(resumeLab(items, 3), items[3]);
  assert.equal(resumeLab(items, 1), items[2]);
  assert.equal(resumeLab(items.slice(0, 2), 0), undefined);
});
