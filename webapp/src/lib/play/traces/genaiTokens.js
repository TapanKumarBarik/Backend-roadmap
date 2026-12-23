// A small byte-level BPE tokenizer, trained here from a stated corpus, so that any text (English, Hindi, emoji) can be cut into tokens and the numbers can be compared with the
// ones lesson 00 of track 01 prints for cl100k_base. It is built the way the GPT family builds its tokenizers: split the text into words with the space in front of them, turn each
// word into UTF-8 bytes (ids 0 to 255), and replay the merges learned in training (ids 256 and up, in the order they were learned). It is a toy: a vocabulary of a few
// hundred entries learned from about 1,000 characters, where cl100k_base has 100,256 learned from a very large body of text.

/** The training text: the sentences of lesson 00's lab and the paragraph of lesson 03's lab. */
export const CORPUS = [
  'The cache only helps if the start of the prompt never changes. A stray space near the top changes every token after it.',
  'Tokenization is essential for strawberry. Hello world. Hello world!',
  'You are a careful assistant.\nAnswer in one sentence.\nCite the source.',
  'An apple, an Apple, APPLE and an apple pie. I like an apple. Apple pie, apple tart.',
  'the tokenizer reads the text and cuts the text into pieces and the pieces are the tokens',
  'a token is a piece of a word or a whole word and the model reads the tokens as numbers',
  'the most common pairs of letters are joined first and the joined pieces are joined again',
  'so the common words become one token and the rare words stay in smaller pieces',
  'a tokenizer that has learned more merges makes shorter sequences but needs a larger table',
  'the training of the tokenizer counts the pairs in the text and the pairs that occur most are merged',
  'The model never sees letters or words; it sees discrete integer ids. An LLM does not read English or code; it processes a sequence of integers looked up from a fixed vocabulary table.',
  'Because the word apple and the word with a space in front of it map to different ids, they get different embedding rows. A single stray space changes the input the model sees.',
  'A prompt cache reuses the longest run of identical tokens from the start of the prompt. The tokens carry their leading space, so a word with a space in front of it is one token.',
  'Why did modern models converge on subword tokenization rather than whole words or raw characters? The vocabulary stays a few hundred thousand rows at most, and any text can be written down.',
  'Frequent words are one token and rare words split into smaller pieces, down to single bytes. Hello world is two tokens, and the same sentence in another script can take many more.',
  'The tokenizer can always fall back to raw bytes, which is why it never needs an unknown token. Every character is a sequence of bytes, so nothing is out of the vocabulary.'
].join('\n');

/** The GPT-2 splitting pattern: contractions, a word with its space in front, a number, a run of symbols, a run of spaces. */
export const PRETOKEN = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;

/** The text as the list of words (with their leading spaces) that BPE runs on separately. */
export const pretokenize = (text) => text.match(PRETOKEN) ?? [];

const encoder = new TextEncoder();
const strictDecoder = new TextDecoder('utf-8', { fatal: true });
export const utf8 = (text) => [...encoder.encode(text)];

/** Learns merges: the most frequent adjacent pair of ids (counted over the words of the corpus), ties to the pair met first, until `maxMerges` or until the best pair occurs once. */
export function trainTokenizer(corpus = CORPUS, maxMerges = 400) {
  const counts = new Map();
  for (const word of pretokenize(corpus)) counts.set(word, (counts.get(word) || 0) + 1);
  let words = [...counts].map(([word, freq]) => ({ ids: utf8(word), freq }));
  const merges = [];
  while (merges.length < maxMerges) {
    const pairs = new Map();
    for (const { ids, freq } of words) {
      for (let i = 0; i + 1 < ids.length; i += 1) {
        const k = ids[i] * 100000 + ids[i + 1];
        const e = pairs.get(k);
        if (e) e.count += freq;
        else pairs.set(k, { pair: [ids[i], ids[i + 1]], count: freq });
      }
    }
    let best = null;
    for (const e of pairs.values()) if (!best || e.count > best.count) best = e;
    if (!best || best.count < 2) break;
    const id = 256 + merges.length;
    merges.push({ pair: best.pair, id, count: best.count });
    words = words.map(({ ids, freq }) => ({ ids: joinPair(ids, best.pair, id), freq }));
  }
  return buildTokenizer(merges);
}

function joinPair(ids, pair, id) {
  const out = [];
  for (let i = 0; i < ids.length; i += 1) {
    if (i + 1 < ids.length && ids[i] === pair[0] && ids[i + 1] === pair[1]) { out.push(id); i += 1; } else out.push(ids[i]);
  }
  return out;
}

/** A tokenizer from a merge list: the bytes of every id, and the rank of every merge. */
export function buildTokenizer(merges) {
  const bytes = Array.from({ length: 256 }, (_, b) => [b]);
  merges.forEach((m) => bytes.push([...bytes[m.pair[0]], ...bytes[m.pair[1]]]));
  return { merges, bytes, size: bytes.length, cache: new Map() };
}

/** Cuts one word (a list of byte ids) by replaying the merges in the order they were learned. */
function encodeWord(tok, wordBytes) {
  let ids = wordBytes;
  for (const m of tok.merges) {
    if (ids.length < 2) break;
    ids = joinPair(ids, m.pair, m.id);
  }
  return ids;
}

/**
 * Encodes a text. Each token: its id, its bytes, the text it stands for (null when its bytes are not a whole UTF-8 text, as with the single bytes of a character that was cut
 * in the middle) and the word it came from.
 */
export function encode(tok, text) {
  const out = [];
  pretokenize(text).forEach((word, w) => {
    let ids = tok.cache.get(word);
    if (!ids) { ids = encodeWord(tok, utf8(word)); tok.cache.set(word, ids); }
    for (const id of ids) out.push({ id, bytes: tok.bytes[id], text: textOf(tok.bytes[id]), word: w });
  });
  return out;
}

function textOf(bytes) {
  try { return strictDecoder.decode(Uint8Array.from(bytes)); } catch { return null; }
}

/** What the reader sees of a token: spaces and line ends made visible, a cut character as its byte in hex. */
export function show(token) {
  if (token.text == null) return `0x${token.bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' 0x')}`;
  return token.text.replace(/ /g, '·').replace(/\n/g, '↵').replace(/\t/g, '→');
}

/** The numbers the lesson talks about, for one text: characters, words (split on spaces, as the lesson's `len(text.split())`), bytes, tokens and the ratios. */
export function measure(tok, text) {
  const tokens = encode(tok, text);
  const chars = [...text].length;
  const words = text.split(/\s+/).filter(Boolean).length;
  const bytes = utf8(text).length;
  const joined = tokens.flatMap((t) => t.bytes);
  const roundTrip = joined.length === bytes && utf8(text).every((b, i) => b === joined[i]);
  return {
    tokens, count: tokens.length, chars, words, bytes, roundTrip,
    charsPerToken: tokens.length ? chars / tokens.length : 0, bytesPerToken: tokens.length ? bytes / tokens.length : 0, tokensPerWord: words ? tokens.length / words : 0,
    cut: tokens.filter((t) => t.text == null).length
  };
}

/** The numbers the lessons print for cl100k_base (tiktoken 0.14.0), for the sample texts the piece offers: shown beside the toy's own, never used in place of them. */
export const CL100K = {
  lab: { count: 25, note: 'lesson 00, lab Step 1: 119 characters, 23 words, 25 tokens, 4.76 characters per token' },
  hello: { count: 2, note: 'lesson 00, Section 6: 2 tokens [9906, 1917]' },
  hindi: { count: 13, note: 'lesson 00, Section 6: 13 tokens for 13 characters (37 bytes)' },
  strawberry: { count: 3, note: 'lesson 00, Section 1: 3 tokens [496, 675, 15717]' },
  apple: { count: 1, note: 'lesson 00, Step 2: [23182]' },
  appleSpace: { count: 2, note: 'lesson 00, Step 2: [23182, 220]' }
};

export const SAMPLES = {
  lab: 'The cache only helps if the start of the prompt never changes. A stray space near the top changes every token after it.',
  hello: 'Hello world',
  hindi: 'नमस्ते दुनिया',
  emoji: 'I ♥ tokens 🙂',
  strawberry: 'strawberry',
  appleSpace: 'apple '
};
