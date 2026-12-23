import test from 'node:test';
import assert from 'node:assert/strict';
import { CL100K, SAMPLES, buildTokenizer, encode, measure, pretokenize, show, trainTokenizer } from './genaiTokens.js';

// The expected ids and counts come from an independent copy of the training and the encoding written in Python (with the `regex` module for the splitting pattern), run on the
// same corpus. The numbers that are about the text (119 characters, 23 words, 13 characters and 37 bytes of Hindi) are the ones lesson 00 of track 01 prints.
const tok = trainTokenizer();
const ids = (text) => encode(tok, text).map((t) => t.id);

test('the toy vocabulary: 256 bytes and 224 merges learned from the stated corpus, the first being " t" (62 times), " a" (46), "he" (41)', () => {
  assert.equal(tok.merges.length, 224);
  assert.equal(tok.size, 480);
  assert.deepEqual(tok.merges.slice(0, 3).map((m) => [m.pair, m.id, m.count]), [[[32, 116], 256, 62], [[32, 97], 257, 46], [[104, 101], 258, 41]]);
  assert.deepEqual(tok.merges.at(-1), { pair: [386, 397], id: 479, count: 2 });
  assert.deepEqual(tok.bytes[258], [104, 101]);
  assert.deepEqual(tok.bytes[259].length, 2, ' s');
});

test('lesson 00 lab Step 1: the sentence is 119 characters and 23 words; the toy cuts it into 37 tokens (cl100k_base: 25), and the pieces join back to the text', () => {
  const m = measure(tok, SAMPLES.lab);
  assert.equal(m.chars, 119);
  assert.equal(m.words, 23);
  assert.equal(m.bytes, 119);
  assert.equal(m.count, 37);
  assert.ok(m.roundTrip);
  assert.deepEqual(ids(SAMPLES.lab).slice(0, 8), [314, 402, 403, 108, 121, 32, 258, 108]);
  assert.deepEqual(m.tokens.slice(0, 5).map(show), ['The', '·cache', '·on', 'l', 'y']);
  assert.equal(CL100K.lab.count, 25);
  assert.equal(Math.round((119 / 25) * 100) / 100, 4.76, 'the lesson\'s characters per token for cl100k_base');
  assert.equal(Math.round(m.charsPerToken * 100) / 100, 3.22);
});

test('lesson 00 Step 2: six spellings of apple are six different inputs, and a trailing space is its own token (id 32) after the word', () => {
  const spellings = ['apple', ' apple', 'apple ', 'Apple', ' Apple', 'APPLE'];
  const all = spellings.map(ids);
  assert.deepEqual(all, [[97, 298], [323], [97, 298, 32], [65, 298], [418], [65, 80, 80, 76, 69]]);
  assert.equal(new Set(all.map((a) => a.join(','))).size, 6);
  assert.deepEqual(ids('apple ').slice(-1), [32], 'the lone space comes last: the word, then a space');
  assert.deepEqual(ids('apple ').slice(0, -1), ids('apple'), 'the word before it is cut as it is without the space');
  assert.equal(CL100K.appleSpace.count, 2, 'cl100k_base: the word is one token, so the word and the space are two');
});

test('lesson 00 Section 6: Hindi is 13 characters and 37 bytes; the toy has no merge for any of them, so it is 37 byte tokens, and no token is a whole character on its own', () => {
  const m = measure(tok, SAMPLES.hindi);
  assert.equal(m.chars, 13);
  assert.equal(m.bytes, 37);
  assert.equal(m.words, 2);
  assert.equal(m.count, 37);
  assert.equal(m.cut, 36, 'every byte except the space is half of a character');
  assert.ok(m.roundTrip);
  assert.equal(show(m.tokens[0]), '0xE0');
  assert.equal(CL100K.hindi.count, 13);
  assert.deepEqual(ids(SAMPLES.hindi).slice(0, 6), [224, 164, 168, 224, 164, 174]);
});

test('an emoji is four bytes and still encodes, a space and a newline are shown visibly, an empty text has no tokens, and a double space is cut from the right', () => {
  const emoji = encode(tok, SAMPLES.emoji);
  assert.equal(emoji.length, 11);
  assert.deepEqual(emoji.slice(-4).map((t) => t.id), [240, 159, 153, 130]);
  assert.equal(measure(tok, SAMPLES.emoji).bytes, 17);
  assert.deepEqual(ids(''), []);
  assert.equal(measure(tok, '').charsPerToken, 0);
  assert.deepEqual(ids('a  b'), [97, 32, 300]);
  assert.deepEqual(encode(tok, 'Hi\nthere').map(show), ['H', 'i', '↵', 'the', 're']);
  assert.deepEqual(ids('Hello world'), [72, 296, 320, 366]);
  assert.deepEqual(ids('strawberry'), [321, 287, 119, 412, 413]);
});

test('the pretokenizer keeps the space with the word that follows, like the lesson says: " apple" is one piece and "apple " is the word and a lone space', () => {
  assert.deepEqual(pretokenize('Hello world'), ['Hello', ' world']);
  assert.deepEqual(pretokenize('apple '), ['apple', ' ']);
  assert.deepEqual(pretokenize("don't stop, 123"), ['don', "'t", ' stop', ',', ' 123']);
});

test('a tokenizer rebuilt from the merge list alone gives the same ids (the merges are the whole tokenizer)', () => {
  const again = buildTokenizer(tok.merges);
  assert.deepEqual(encode(again, SAMPLES.lab).map((t) => t.id), ids(SAMPLES.lab));
});
