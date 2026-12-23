// Lesson 14 of track 01 (multilingual tokenization): how a byte-level tokenizer can cut a UTF-8 character in two, what decoding one token at a time prints, and what a
// stream decoder that buffers the unfinished bytes does instead.
//
// Exact: the UTF-8 bytes of the text (TextEncoder), the byte-pair-merge algorithm, which tokens are valid UTF-8 on their own, the per-token decode (TextDecoder, which replaces
// an unfinished sequence by one U+FFFD as Python does) and the buffering decoder below, checked against TextDecoder's own streaming mode on random cuts.
// A toy: the merge lists. They are tiny and written by hand, tuned so that three strings split the way the lesson measured: with `small` (like cl100k_base on these strings)
// the Hindi word मौसम is 5 tokens and the rocket 3, with `large` (like o200k_base) the word is 3 tokens and the rocket 2. Nothing else about a real vocabulary is copied.

const pairs = (list) => list.map(([a, b]) => [a, b]);

// A merge is [left token, right token] as the hex of their bytes; the lower the position in the list the earlier it is applied.
const ASCII = [['74', '68'], ['74 68', '65'], ['69', '6e'], ['69 6e', '67'], ['65', '72'], ['61', '6e'], ['6f', '6e'], ['72', '65'], ['65', '73'], ['68', '65']];
const SHARED = [['c3', 'a9']];

export const VOCABS = {
  small: {
    merges: pairs([['e0', 'a4'], ['e0 a4', 'ae'], ['e0 a4', 'b8'], ['e0', 'a5'], ['f0', '9f'], ['e2', '80'], ...SHARED, ...ASCII])
  },
  large: {
    merges: pairs([['e0', 'a4'], ['e0', 'a5'], ['f0', '9f'], ['e2', '80'], ['e0 a4', 'ae'], ['e0 a4', 'b8'], ['e0 a5', '8c'], ['e0 a4 b8', 'e0 a4 ae'], ['f0 9f', '9a'], ['f0 9f', '91'], ['e2 80', '8d'], ...SHARED, ...ASCII])
  }
};
for (const vocab of Object.values(VOCABS)) vocab.rank = new Map(vocab.merges.map(([a, b], i) => [`${a}|${b}`, i]));

const hex = (bytes) => bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ');
export { hex };
const encoder = new TextEncoder();
/** The UTF-8 bytes of a text. */
export const utf8 = (text) => Array.from(encoder.encode(text));
/** Python's `bytes.decode('utf-8', errors='replace')` (an unfinished sequence becomes one U+FFFD). */
export const decodeReplace = (bytes) => new TextDecoder('utf-8').decode(Uint8Array.from(bytes));
/** Whether the bytes are valid UTF-8 on their own: a token for which this is false cuts a character. */
export function validAlone(bytes) {
  try { new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes)); return true; } catch { return false; }
}

/** Splits text into the pieces the merges work inside (a word with the space before it, a run of digits, a run of other marks, white space): the habit of GPT-style tokenizers. */
const PRE = / ?[A-Za-z]+| ?\d+| ?[^\sA-Za-z\d]+|\s+/gu;

function bpe(bytes, vocab) {
  let tokens = bytes.map((b) => [b]);
  for (;;) {
    let best = -1;
    let rank = Infinity;
    for (let i = 0; i + 1 < tokens.length; i += 1) {
      const r = vocab.rank.get(`${hex(tokens[i])}|${hex(tokens[i + 1])}`);
      if (r !== undefined && r < rank) { rank = r; best = i; }
    }
    if (best < 0) return tokens;
    tokens = [...tokens.slice(0, best), [...tokens[best], ...tokens[best + 1]], ...tokens.slice(best + 2)];
  }
}

/** The toy tokenizer: the tokens (as byte lists) of a text, in order. Every one of the 256 single bytes is a token, as in the real byte-level vocabularies. */
export function tokenize(text, vocabName = 'small') {
  const vocab = VOCABS[vocabName];
  const out = [];
  for (const piece of text.match(PRE) ?? []) out.push(...bpe(utf8(piece), vocab));
  return out;
}

const needed = (first) => (first < 0x80 ? 1 : first >= 0xc2 && first <= 0xdf ? 2 : first >= 0xe0 && first <= 0xef ? 3 : first >= 0xf0 && first <= 0xf4 ? 4 : null);
export { needed as bytesNeeded };

/**
 * The buffering decoder of the lesson (Step 1): the first byte of a character says how many bytes it has; hold the bytes back until they are all there. One byte at a time via
 * `push`, which returns the text that became complete (usually ''). `buffer` and `total` say what is held and how many bytes the unfinished character needs. A byte that cannot
 * continue the character in the buffer ends it as one U+FFFD and starts over, as TextDecoder does.
 */
export class Utf8Stream {
  constructor() { this.reset(); }

  reset() { this.buffer = []; this.total = 0; this.low = 0x80; this.high = 0xbf; this.code = 0; }

  push(byte) {
    if (this.buffer.length === 0) {
      const n = needed(byte);
      if (n === null) return '�';
      if (n === 1) return String.fromCharCode(byte);
      this.total = n;
      this.code = byte & (0xff >> (n + 1));
      if (byte === 0xe0) this.low = 0xa0;
      if (byte === 0xed) this.high = 0x9f;
      if (byte === 0xf0) this.low = 0x90;
      if (byte === 0xf4) this.high = 0x8f;
      this.buffer = [byte];
      return '';
    }
    if (byte < this.low || byte > this.high) { this.reset(); return `�${this.push(byte)}`; }
    this.low = 0x80;
    this.high = 0xbf;
    this.buffer.push(byte);
    this.code = (this.code << 6) | (byte & 0x3f);
    if (this.buffer.length < this.total) return '';
    const text = String.fromCodePoint(this.code);
    this.reset();
    return text;
  }

  /** The stream has ended: what an incomplete character becomes. `replace` gives one U+FFFD, `strict` raises (Python: UnicodeDecodeError, unexpected end of data). */
  finish() {
    if (this.buffer.length === 0) return { text: '', error: null };
    const held = this.buffer.slice();
    this.reset();
    return { text: '�', error: 'UnicodeDecodeError: unexpected end of data', held };
  }
}

/** Python's `codecs.getincrementaldecoder("utf-8")` run over `chunks`: the text and whether the stream ended cleanly. */
export function decodeChunks(chunks) {
  const stream = new Utf8Stream();
  let text = '';
  for (const chunk of chunks) for (const b of chunk) text += stream.push(b);
  const end = stream.finish();
  return { text: text + end.text, clean: end.error === null };
}

/**
 * Feeds a text to both decoders, chunk by chunk. `unit` 'token' feeds the toy tokenizer's tokens, 'byte' one byte at a time (the lesson's Step 2). frames[0] is the start; frame i
 * is after chunk i: the chunk, what decoding that chunk alone prints, what the buffering decoder released, what it still holds, and both texts so far.
 */
export function streamFrames(text, { vocab = 'small', unit = 'token' } = {}) {
  const bytes = utf8(text);
  const chunks = unit === 'byte' ? bytes.map((b) => [b]) : tokenize(text, vocab);
  const stream = new Utf8Stream();
  const frames = [{ index: 0, chunk: [], naive: '', released: '', held: [], total: 0, naiveSoFar: '', textSoFar: '', cut: false }];
  let naiveSoFar = '';
  let textSoFar = '';
  chunks.forEach((chunk, i) => {
    const naive = decodeReplace(chunk);
    let released = '';
    for (const b of chunk) released += stream.push(b);
    naiveSoFar += naive;
    textSoFar += released;
    frames.push({ index: i + 1, chunk, naive, released, held: stream.buffer.slice(), total: stream.total, naiveSoFar, textSoFar, cut: !validAlone(chunk) });
  });
  const end = stream.finish();
  const cutTokens = frames.filter((f) => f.cut).length;
  return {
    bytes, chunks, frames,
    summary: {
      byteCount: bytes.length,
      codePoints: Array.from(text).length,
      tokenCount: chunks.length,
      cutTokens,
      naiveText: naiveSoFar,
      naiveReplacements: Array.from(naiveSoFar).filter((c) => c === '�').length - Array.from(text).filter((c) => c === '�').length,
      streamText: textSoFar + end.text,
      exact: textSoFar + end.text === text,
      releases: frames.filter((f) => f.released !== '').length,
      end
    }
  };
}

/** What a stream that stops after `n` bytes does: the text so far, and what a strict and a replacing final flush say (the lesson's Step 2). */
export function endsEarly(text, n) {
  const stream = new Utf8Stream();
  let text0 = '';
  for (const b of utf8(text).slice(0, n)) text0 += stream.push(b);
  const end = stream.finish();
  return { text: text0, held: end.held ?? [], strict: end.error, flush: end.text, replace: text0 + end.text };
}
