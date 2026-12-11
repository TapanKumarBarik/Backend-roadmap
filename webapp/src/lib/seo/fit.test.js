import test from 'node:test';
import assert from 'node:assert/strict';
import { DESCRIPTION_MAX, TITLE_MAX, cutAtClause, cutText, fitDescription, indefinite, withBrand } from './fit.js';

test('the brand is added to a title only when the whole still fits', () => {
  assert.equal(withBrand('LRU Cache', 'Backend Roadmap'), 'LRU Cache · Backend Roadmap');
  const long = 'Chandy-Lamport Distributed Snapshot Protocol';
  assert.equal(withBrand(long, 'Backend Roadmap'), long, 'the name alone is kept: the brand would push it past a result\'s width');
  assert.ok(withBrand('x'.repeat(41), 'Backend Roadmap').length <= TITLE_MAX + 1);
});

test('a or an, before a word or a number, as it is read aloud', () => {
  for (const word of ['advanced', 'intermediate', 'easy', '8-question', '11-question', '18-question']) assert.equal(indefinite(word), 'an', word);
  for (const word of ['beginner', 'hard', '16-question', '4-question', '80x', '108-question']) assert.equal(indefinite(word), word === '80x' ? 'an' : 'a', word);
});

test('a text is cut at a clause that still reads as a thought, with a full stop, and not at a word', () => {
  const long = 'A recursive function has a base case that answers directly and a recursive case that calls itself on a smaller input, and each call waits on the call stack until the calls it made return.';
  assert.equal(cutAtClause(long), 'A recursive function has a base case that answers directly and a recursive case that calls itself on a smaller input.');
  assert.equal(cutAtClause('word '.repeat(60)), null, 'no clause to cut at');
  assert.equal(cutAtClause(`A thing (with a long aside, which goes on and on and on for a very long while, and then some more words (and more) to fill ${'the room '.repeat(10)}.`), null, 'a clause inside brackets is not a place to cut');
  assert.ok(cutText('word '.repeat(60)).endsWith('…'));
  assert.ok(cutText('word '.repeat(60)).length <= DESCRIPTION_MAX);
  assert.equal(cutText('short.'), 'short.');
});

test('a description is the lead and the fullest tail that fits, and the lead is cut to leave room for the shortest', () => {
  const tails = ['A beginner Python problem on strings: write the function and run it against its tests in your browser.', 'A beginner Python problem you run in your browser.', 'Try it in your browser.'];
  assert.equal(fitDescription('Count how many times the word bob occurs in a text', tails), 'Count how many times the word bob occurs in a text. A beginner Python problem on strings: write the function and run it against its tests in your browser.');
  const middle = fitDescription('Count how many times the word bob occurs in a text, counting every place it starts even when two copies share a letter', tails);
  assert.ok(middle.endsWith(tails[1]) || middle.endsWith(tails[2]), middle);
  assert.ok(middle.length <= DESCRIPTION_MAX);
  const quiz = fitDescription('The base case and the recursive case, tracing what a recursive function returns and prints, counting its calls and the frames waiting on the call stack, the three usual bugs.', ['A 16-question beginner quiz on algorithms, with an explanation for every answer.', '16 questions, each explained.', 'Each answer explained.']);
  assert.ok(quiz.endsWith('16 questions, each explained.') && quiz.length <= DESCRIPTION_MAX && quiz.length > 110, quiz);
  const huge = fitDescription(`${'A long lead that goes on, '.repeat(30)}the end`, tails);
  assert.ok(huge.length <= DESCRIPTION_MAX && huge.endsWith(tails[1]), huge);
  assert.ok(huge.startsWith('A long lead that goes on'));
});
