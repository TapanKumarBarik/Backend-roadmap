import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTakeawayCards, extractGlossaryCards } from './lessonCards.mjs';

const body = [
  '',
  '- **How many tokens is `Hello world`?** Two in `cl100k_base`: `[9906, 1917]`.',
  '- **Does a space bind to the word before it?** No: it binds to the word after it, so `" apple"` is one token.',
  '',
  'A paragraph that is not a bullet is not a card.'
].join('\n');

test('a Key takeaways bullet becomes a question card: the bold question in front, the fact behind', () => {
  const cards = extractTakeawayCards(body);
  assert.equal(cards.length, 2);
  assert.deepEqual(cards[0], { kind: 'quiz', front: 'How many tokens is Hello world?', back: 'Two in cl100k_base: [9906, 1917].' });
  assert.equal(cards[1].front, 'Does a space bind to the word before it?');
  assert.match(cards[1].back, /^No: it binds to the word after it/);
});

test('the takeaway cards use the question-card kind, the glossary ones keep theirs', () => {
  const glossary = extractGlossaryCards('- **token**: a piece of text the model reads as one integer.');
  assert.equal(glossary[0].kind, 'glossary');
  assert.equal(extractTakeawayCards('- **token**: a piece of text.')[0].kind, 'quiz');
});

test('a section with no bullets gives no cards', () => {
  assert.deepEqual(extractTakeawayCards('Just a sentence.'), []);
});
