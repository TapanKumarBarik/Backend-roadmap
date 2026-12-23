import test from 'node:test';
import assert from 'node:assert/strict';
import { Utf8Stream, VOCABS, bytesNeeded, decodeChunks, decodeReplace, endsEarly, hex, streamFrames, tokenize, utf8, validAlone } from './genaiUtf8.js';

// Expected values: what the lesson's own programs print (lesson 14 of track 01, Section 4 and Steps 1 to 2, standard-library parts run again with Python 3.13), and the real tokens
// of tiktoken 0.14.0 for the three strings the toy vocabularies are tuned to (cl100k_base for `small`, o200k_base for `large`).
const FAMILY = '\u{1F468}‍\u{1F469}‍\u{1F467}';
const WORD = 'मौसम';
const ROCKET = '\u{1F680}';
const hexes = (text, vocab) => tokenize(text, vocab).map(hex);

test('the toy `small` vocabulary splits the three strings exactly as cl100k_base does: मौसम in 5 tokens (e0 a5 | 8c cut), the rocket in 3, the family emoji in 13', () => {
  assert.deepEqual(hexes(WORD, 'small'), ['e0 a4 ae', 'e0 a5', '8c', 'e0 a4 b8', 'e0 a4 ae']);
  assert.deepEqual(hexes(ROCKET, 'small'), ['f0 9f', '9a', '80']);
  assert.deepEqual(hexes(FAMILY, 'small'), ['f0 9f', '91', 'a8', 'e2 80', '8d', 'f0 9f', '91', 'a9', 'e2 80', '8d', 'f0 9f', '91', 'a7']);
});

test('the toy `large` vocabulary splits them as o200k_base does: मौसम in 3 tokens with no cut, the rocket in 2 (f0 9f 9a | 80), the family emoji in 8', () => {
  assert.deepEqual(hexes(WORD, 'large'), ['e0 a4 ae', 'e0 a5 8c', 'e0 a4 b8 e0 a4 ae']);
  assert.deepEqual(hexes(ROCKET, 'large'), ['f0 9f 9a', '80']);
  assert.deepEqual(hexes(FAMILY, 'large'), ['f0 9f 91', 'a8', 'e2 80 8d', 'f0 9f 91', 'a9', 'e2 80 8d', 'f0 9f 91', 'a7']);
});

test('every vocabulary reproduces the text from its tokens, and every byte alone is a token (an unmerged text is as many tokens as bytes)', () => {
  const samples = ['The weather is pleasant today.', 'आज मौसम अच्छा है।', '今天天气很好。', 'café ☕ 🚀 ok', '안녕하세요', 'line one\nline two', '  spaced   out  ', ''];
  for (const vocab of Object.keys(VOCABS)) {
    for (const s of samples) assert.deepEqual(tokenize(s, vocab).flat(), utf8(s), `${vocab}: ${JSON.stringify(s)}`);
  }
  assert.equal(tokenize('今天', 'small').length, 6, '6 bytes, no merges for Han in the toy: 6 tokens');
  assert.ok(tokenize('the thing', 'small').length < utf8('the thing').length, 'English merges make it shorter');
});

test('Section 4: decoding each token alone gives म��सम and the incremental decoder gives मौसम, with an empty release after token 2', () => {
  const r = streamFrames(WORD, { vocab: 'small' });
  assert.equal(r.summary.naiveText, 'म��सम');
  assert.deepEqual(r.frames.slice(1).map((f) => f.naive), ['म', '�', '�', 'स', 'म']);
  assert.deepEqual(r.frames.slice(1).map((f) => f.released), ['म', '', 'ौ', 'स', 'म']);
  assert.equal(r.summary.streamText, WORD);
  assert.equal(r.summary.exact, true);
  assert.deepEqual([r.summary.tokenCount, r.summary.cutTokens, r.summary.naiveReplacements], [5, 2, 2]);
  assert.deepEqual(r.frames[2].held, [0xe0, 0xa5], 'after token 2 the decoder holds e0 a5 and needs 3 bytes');
  assert.equal(r.frames[2].total, 3);
});

test('Step 1: the first byte says how long the character is (1, 2, 3, 3 and 4 bytes for a, я, म, 今 and 🚀), and the hand-fed vowel sign waits at e0 and e0 a5 and emits at 8c', () => {
  const printed = [['a', '61', 1], ['я', 'd1 8f', 2], ['म', 'e0 a4 ae', 3], ['今', 'e4 bb 8a', 3], [ROCKET, 'f0 9f 9a 80', 4]];
  for (const [ch, h, n] of printed) {
    assert.equal(hex(utf8(ch)), h);
    assert.equal(bytesNeeded(utf8(ch)[0]), n);
    assert.equal(utf8(ch).length, n);
  }
  assert.equal(bytesNeeded(0x8c), null, 'a continuation byte starts nothing');
  const s = new Utf8Stream();
  const steps = utf8('ौ').map((b) => [s.push(b), s.buffer.length, s.total]);
  assert.deepEqual(steps, [['', 1, 3], ['', 2, 3], ['ौ', 0, 0]]);
});

test('Step 1: every way of cutting the 20 bytes of "मौसम 🚀 ok" into three chunks decodes correctly: 231 ways', () => {
  const text = 'मौसम 🚀 ok';
  const data = utf8(text);
  assert.equal(data.length, 20);
  let ways = 0;
  for (let first = 0; first <= data.length; first += 1) {
    for (let second = first; second <= data.length; second += 1) {
      ways += 1;
      const r = decodeChunks([data.slice(0, first), data.slice(first, second), data.slice(second)]);
      assert.equal(r.text, text, `cut at ${first} and ${second}`);
      assert.equal(r.clean, true);
    }
  }
  assert.equal(ways, 231);
});

test('Step 2: the family emoji is 18 bytes and 5 code points; fed one byte at a time it releases at bytes 4, 7, 11, 14 and 18', () => {
  const r = streamFrames(FAMILY, { unit: 'byte' });
  assert.deepEqual([r.summary.byteCount, r.summary.codePoints], [18, 5]);
  assert.deepEqual(r.frames.filter((f) => f.released).map((f) => [f.index, f.released.codePointAt(0).toString(16)]), [[4, '1f468'], [7, '200d'], [11, '1f469'], [14, '200d'], [18, '1f467']]);
  assert.deepEqual(r.frames.filter((f) => f.released).map((f) => Array.from(f.textSoFar).length), [1, 2, 3, 4, 5]);
  assert.equal(r.summary.releases, 5);
});

test('with the toy tokens the family emoji is emitted in 5 steps too (13 tokens, 8 with the larger vocabulary), and every token of the small vocabulary cuts a character', () => {
  const small = streamFrames(FAMILY, { vocab: 'small' });
  assert.deepEqual([small.summary.tokenCount, small.summary.releases, small.summary.cutTokens, small.summary.naiveReplacements], [13, 5, 13, 13]);
  const large = streamFrames(FAMILY, { vocab: 'large' });
  assert.deepEqual([large.summary.tokenCount, large.summary.releases, large.summary.cutTokens], [8, 5, 6], 'the two joiners e2 80 8d are whole characters');
  assert.equal(large.summary.streamText, FAMILY);
});

test('the rocket: 3 tokens give three replacement characters in `small` and 2 tokens give \'��\' in `large`, as the lesson\'s "change one thing" says; the decoder gives the rocket back', () => {
  const small = streamFrames(ROCKET, { vocab: 'small' });
  assert.equal(small.summary.naiveText, '���');
  assert.deepEqual(small.frames.slice(1).map((f) => f.released), ['', '', ROCKET]);
  const large = streamFrames(ROCKET, { vocab: 'large' });
  assert.equal(large.summary.naiveText, '��');
  assert.deepEqual(large.frames.slice(1).map((f) => f.held.length), [3, 0]);
  assert.equal(large.summary.streamText, ROCKET);
  assert.equal(streamFrames(WORD, { vocab: 'large' }).summary.cutTokens, 0, 'a bigger vocabulary changed where the cuts fall for the word, not whether an emoji can be cut');
});

test('Step 2: a stream that stops after 5 of the 18 bytes raises UnicodeDecodeError (strict) or leaves one U+FFFD (replace); 0xFF is never valid, so b"\\xff\\xe0" is two replacement characters', () => {
  const e = endsEarly(FAMILY, 5);
  assert.equal(e.strict, 'UnicodeDecodeError: unexpected end of data');
  assert.equal(e.replace, '\u{1F468}�'.replace('\u{1F468}', '\u{1F468}'));
  assert.deepEqual(e.held, [0xe2]);
  assert.equal(endsEarly(FAMILY, 4).strict, null);
  assert.equal(endsEarly(FAMILY, 18).replace, FAMILY);
  assert.equal(decodeReplace([0xff, 0xe0]), '��');
  assert.equal(decodeChunks([[0xff, 0xe0]]).text, '��');
});

test('the buffering decoder agrees with TextDecoder\'s own streaming mode on 4,000 random byte strings cut at random places (valid, invalid, truncated, overlong, surrogates)', () => {
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const interesting = [0x00, 0x41, 0x7f, 0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf, 0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xe1, 0xec, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf4, 0xf5, 0xff];
  for (let k = 0; k < 4000; k += 1) {
    const bytes = Array.from({ length: rnd(12) }, () => (rnd(3) === 0 ? rnd(256) : interesting[rnd(interesting.length)]));
    const cuts = [0, ...Array.from({ length: rnd(3) }, () => rnd(bytes.length + 1)), bytes.length].sort((a, b) => a - b);
    const chunks = cuts.slice(1).map((c, i) => bytes.slice(cuts[i], c));
    const reference = new TextDecoder('utf-8');
    let expected = '';
    for (const c of chunks) expected += reference.decode(Uint8Array.from(c), { stream: true });
    expected += reference.decode();
    assert.equal(decodeChunks(chunks).text, expected, `bytes ${hex(bytes)} cut ${JSON.stringify(cuts)}`);
  }
});

test('valid-alone: the lesson\'s cut tokens are the ones whose bytes are not valid UTF-8 by themselves', () => {
  assert.equal(validAlone([0xe0, 0xa5]), false);
  assert.equal(validAlone([0x8c]), false);
  assert.equal(validAlone([0xe0, 0xa4, 0xae]), true);
  assert.equal(validAlone([0x20, 0xe0, 0xa4, 0xae]), true, 'a space and a whole character');
  assert.equal(validAlone([0x20, 0xe0, 0xa4]), false);
});
