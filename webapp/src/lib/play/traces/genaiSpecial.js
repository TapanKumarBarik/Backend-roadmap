// A toy tokenizer with a switch "parse special-token strings in the text", the one of lesson 09 of track 01 (lab Step 1): ordinary text is its UTF-8 bytes (ids 0 to 255) and four
// control tokens have ids above 255. Two things are added so that the other steps of the lesson can be shown on it: a fifth control token, <|endoftext|>, and three merges (a+b,
// c+d, ab+cd) so that "no merge crosses a cut" can be seen. None of this is a real vocabulary: the real numbers (tiktoken's cl100k_base, the Llama 3 tokenizer) are in `REAL`,
// printed by the lesson and checked in the tests, and are shown beside the toy's never in place of it.

export const SPECIALS = { '<|begin|>': 256, '<|user|>': 257, '<|end_turn|>': 258, '<|assistant|>': 259, '<|endoftext|>': 260 };
export const MERGES = [[97, 98, 261], [99, 100, 262], [261, 262, 263]]; // ab, cd, abcd
const NAMES = Object.fromEntries(Object.entries(SPECIALS).map(([name, id]) => [id, name]));
const PATTERN = new RegExp(`(${Object.keys(SPECIALS).sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: false });

const MERGE_TEXT = { 261: 'ab', 262: 'cd', 263: 'abcd' };

/** Replays the merges on one run of ordinary text (its bytes). A control token is never inside a run, so no merge reaches across it. */
function bytesOf(text, merges) {
  let ids = [...encoder.encode(text)];
  if (!merges) return ids;
  for (const [a, b, id] of MERGES) {
    const out = [];
    for (let i = 0; i < ids.length; i += 1) {
      if (i + 1 < ids.length && ids[i] === a && ids[i + 1] === b) { out.push(id); i += 1; } else out.push(ids[i]);
    }
    ids = out;
  }
  return ids;
}

/**
 * Encodes a text. With `parse` on the text is cut at every special-token string first (the longest string wins) and each string becomes its control id; the text between the cuts
 * is encoded on its own. With `parse` off the whole text is ordinary bytes. `merges` (default off, as in the lesson's toy) applies the three toy merges inside each run.
 * Each token: its id, its kind ('control', 'merge' or 'byte') and the text it stands for.
 */
export function encode(text, { parse = true, merges = false } = {}) {
  const parts = parse ? text.split(PATTERN) : [text];
  const tokens = [];
  for (const part of parts) {
    if (parse && Object.hasOwn(SPECIALS, part)) { tokens.push({ id: SPECIALS[part], kind: 'control', text: part }); continue; }
    for (const id of bytesOf(part, merges)) {
      if (id >= 261) tokens.push({ id, kind: 'merge', text: MERGE_TEXT[id] });
      else tokens.push({ id, kind: 'byte', text: decoder.decode(Uint8Array.of(id)) });
    }
  }
  return tokens;
}

export const controlsOf = (tokens) => tokens.filter((t) => t.kind === 'control').map((t) => t.id);
export const nameOf = (id) => NAMES[id];

/** The runs of a token list for display: every control token on its own, and each stretch of ordinary tokens between them as one run (its text, its ids). */
export function runs(tokens) {
  const out = [];
  for (const t of tokens) {
    if (t.kind === 'control') out.push({ control: true, id: t.id, text: t.text });
    else if (out.length && !out.at(-1).control) { const r = out.at(-1); r.ids.push(t.id); r.bytes.push(t); } else out.push({ control: false, ids: [t.id], bytes: [t] });
  }
  for (const r of out) if (!r.control) r.text = decoder.decode(Uint8Array.from(r.bytes.flatMap((t) => (t.kind === 'merge' ? [...encoder.encode(t.text)] : [t.id]))));
  return out;
}

/**
 * The prompt of lesson 09's Step 1 around a user message, built three ways:
 * 'naive': one string (template + user text), tokenized with parsing on; 'off': the same string with parsing off (nothing is a control token, not even the template's);
 * 'safe': the template's control ids are added by you and the user text is tokenized with parsing off.
 */
export function buildPrompt(userText, mode) {
  const control = (name) => ({ id: SPECIALS[name], kind: 'control', text: name });
  if (mode === 'safe') return [control('<|begin|>'), control('<|user|>'), ...encode(userText, { parse: false }), control('<|end_turn|>'), control('<|assistant|>')];
  return encode(`<|begin|><|user|>${userText}<|end_turn|><|assistant|>`, { parse: mode === 'naive' });
}

/** A prompt for one message should hold exactly these control ids. */
export const EXPECTED_CONTROLS = [256, 257, 258, 259];

/** The numbers the lesson prints for the real tokenizers (tiktoken 0.14.0, cl100k_base; the Llama 3 tokenizer files), to be shown beside the toy's. */
export const REAL = {
  cl100k: {
    abcd: [69744],
    cut: [370, 100257, 4484],
    endoftext: 100257,
    literal: [27, 91, 8862, 728, 428, 91, 29],
    helloWorld: [9906, 100257, 10343],
    near: { '<|endoftext|': 6, '<|ENDOFTEXT|>': 7, ' <|endoftext|>': 2, '<|endoftext|>>': 2 }
  },
  llama3: { eot: 128009, endOfText: 128001, instruct: [128001, 128009], base: [128001] }
};

/** A scripted stand-in for a model (lab Step 4 of the lesson): a short reply, the end-of-turn token, and the start of a made-up next turn. Real Llama 3 ids and pieces. */
export const SCRIPT = [
  [40914, 'Sure'], [11, ','], [1618, ' here'], [499, ' you'], [733, ' go'], [13, '.'],
  [128009, '<|eot_id|>'],
  [128006, '<|start_header_id|>'], [882, 'user'], [128007, '<|end_header_id|>'], [271, '\n\n'], [3112, 'And'], [832, ' one'], [810, ' more'], [3245, ' thing'], [30, '?']
].map(([id, text]) => ({ id, text }));
export const REPLY_LENGTH = 6;

/** The serving loop: take the next id, keep it, stop if it is in the stop set (or at `maxNew`). `steps` records each id with whether it ended the loop. */
export function generate(stopIds, maxNew = 40) {
  const stop = new Set(stopIds);
  const out = [];
  const steps = [];
  for (const token of SCRIPT) {
    out.push(token);
    const ended = stop.has(token.id) || out.length >= maxNew;
    steps.push({ ...token, stop: stop.has(token.id), ended });
    if (ended) break;
  }
  const last = out.at(-1);
  return { out, steps, endedByStop: stop.has(last.id), text: out.map((t) => t.text).join('') };
}
