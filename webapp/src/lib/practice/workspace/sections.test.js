import test from 'node:test';
import assert from 'node:assert/strict';
import { plainTitle, splitStatement, wantsContents } from './sections.js';

const STATEMENT = [
  'This is **step 3 of 3**. Keep it tidy.',
  '',
  '**New idea: reservations.** A member can queue for a book.',
  '',
  '**What changes**',
  '',
  '- `available(isbn)` is now fewer.',
  '',
  '**What is new**',
  '',
  '- `reserve(member, isbn)` queues.',
  '',
  '**Examples**',
  '',
  '```python',
  'lib.reserve("a", "1")',
  '',
  '**not a heading inside a fence**',
  '```'
].join('\n');

test('a statement written with bold lines is cut at those lines, and a bold sentence that carries on is not one', () => {
  const { intro, sections } = splitStatement(STATEMENT);
  assert.match(intro, /step 3 of 3/);
  assert.match(intro, /New idea: reservations\./);
  assert.deepEqual(sections.map((s) => s.title), ['What changes', 'What is new', 'Examples']);
  assert.match(sections[0].body, /available\(isbn\)/);
  assert.match(sections[2].body, /not a heading inside a fence/);
  assert.equal(sections[2].body.startsWith('```python'), true);
});

test('# headings win over bold lines, at the level of the shallowest one, and sub-headings stay inside their part', () => {
  const md = ['Intro.', '', '## One', '', '**Bold line**', '', 'text', '', '### Deeper', '', 'more', '', '## Two', '', 'body'].join('\n');
  const { intro, sections } = splitStatement(md);
  assert.equal(intro, 'Intro.');
  assert.deepEqual(sections.map((s) => s.title), ['One', 'Two']);
  assert.match(sections[0].body, /\*\*Bold line\*\*/);
  assert.match(sections[0].body, /### Deeper/);
});

test('a statement with no heading is left whole, and one with a single heading is cut there when the caller allows it', () => {
  const md = 'Write `f`.\n\nSome words.\n\n```python\nf(1)\n```';
  assert.deepEqual(splitStatement(md), { intro: md, sections: [] });
  const one = 'Write `f`.\n\n**Examples**\n\n```python\nf(1)\n```';
  assert.deepEqual(splitStatement(one).sections.map((s) => s.title), ['Examples']);
  assert.deepEqual(splitStatement(one, { min: 2 }), { intro: one, sections: [] });
  assert.deepEqual(splitStatement(''), { intro: '', sections: [] });
  assert.deepEqual(splitStatement(undefined), { intro: '', sections: [] });
});

test('two parts with the same title get different ids, and the ids are safe to use in an address', () => {
  const { sections } = splitStatement('## Notes\n\na\n\n## Notes\n\nb');
  assert.deepEqual(sections.map((s) => s.id), ['notes', 'notes-2']);
});

test('a title loses its markdown, its colon and its full stop', () => {
  assert.equal(plainTitle('What `changes`:'), 'What changes');
  assert.equal(plainTitle('See [the docs](https://x.y)'), 'See the docs');
  assert.equal(plainTitle('Books and members'), 'Books and members');
});

test('a table of contents is for a long statement with at least three parts', () => {
  const { sections } = splitStatement(STATEMENT);
  assert.equal(wantsContents(STATEMENT, sections), false, 'three parts but short');
  assert.equal(wantsContents(STATEMENT + ' '.repeat(2000), sections), true);
  assert.equal(wantsContents('x'.repeat(5000), sections.slice(0, 2)), false);
});
