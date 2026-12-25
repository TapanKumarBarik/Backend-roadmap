// The label mask and the loss denominators of lesson 05 of track 04 (Supervised Fine-Tuning), Section 4: a toy word-level "tokenizer" whose ids are handed out in the order words
// are first seen, an example built as "Instruction: ... Response:" plus the answer and an end token, labels that copy the ids and set the prompt positions to -100, a batch padded
// to its longest row with ids 0 and labels -100, and the three ways of averaging a loss over micro-batches. The program is the lesson's, step for step.

export const IGNORE = -100;
export const EOS = '<eos>';
export const PAIRS = [['What is the capital of France ?', 'The capital of France is Paris .'], ['Name a prime number .', 'Seven .']];
/** The lesson's constructed per-token losses: a short answer the model finds hard (3 tokens at 2.0) and a long one it finds easy (12 tokens at 1.0). */
export const MICRO = [{ tokens: 3, loss: 2.0 }, { tokens: 12, loss: 1.0 }];
export const LIMITS = { words: 14, tokens: 400 };

const words = (text) => String(text).split(/\s+/).filter(Boolean).slice(0, LIMITS.words);

/** A vocabulary that hands out the next id to a word it has not seen (Python's dict.setdefault(w, len(vocab))). */
export function makeVocab() {
  const ids = new Map();
  return { id: (w) => { if (!ids.has(w)) ids.set(w, ids.size); return ids.get(w); }, size: () => ids.size, entries: () => [...ids] };
}

/**
 * One example: the prompt "Instruction:", the instruction words and "Response:", then the answer words and, when `eos` is on, the end token. The labels are the ids of the answer
 * and -100 for the prompt (or the ids of everything when `maskPrompt` is off, the mistake the lesson warns about).
 */
export function buildExample(vocab, instruction, response, { eos = true, maskPrompt = true } = {}) {
  const promptWords = ['Instruction:', ...words(instruction), 'Response:'];
  const answerWords = [...words(response), ...(eos ? [EOS] : [])];
  const prompt = promptWords.map(vocab.id);
  const answer = answerWords.map(vocab.id);
  const ids = [...prompt, ...answer];
  const labels = maskPrompt ? [...prompt.map(() => IGNORE), ...answer] : [...ids];
  return { ids, labels, tokens: [...promptWords, ...answerWords], prompt: prompt.length, answer: answer.length };
}

/** Pads every row to the longest with id 0 and label -100 (padding carries no loss either). `real` is the length before padding. */
export function padBatch(examples) {
  const width = Math.max(0, ...examples.map((e) => e.ids.length));
  return examples.map((e) => ({ ...e, real: e.ids.length, ids: [...e.ids, ...Array(width - e.ids.length).fill(0)], labels: [...e.labels, ...Array(width - e.labels.length).fill(IGNORE)], tokens: [...e.tokens, ...Array(width - e.tokens.length).fill('<pad>')] }));
}

/** The batch the lesson prints: the examples built with one shared vocabulary, padded, and the count of positions that carry a label. */
export function analyse(pairs = PAIRS, options = {}) {
  const vocab = makeVocab();
  const rows = padBatch(pairs.map(([i, r]) => buildExample(vocab, i, r, options)));
  const scored = rows.reduce((n, row) => n + row.labels.filter((l) => l !== IGNORE).length, 0);
  const real = rows.reduce((n, row) => n + row.real, 0);
  return { rows, scored, real, share: real ? scored / real : 0, vocab: vocab.entries() };
}

/**
 * The three averages of the lesson over micro-batches of `tokens` tokens that each have the per-token loss `loss`: the mean over all tokens (what one big batch computes), the mean of
 * the micro-batch means (naive accumulation), and the sum with no denominator; and the weight a token gets in each micro-batch under the naive average.
 */
export function denominators(micro = MICRO) {
  const parts = micro.filter((m) => m.tokens > 0);
  const total = parts.reduce((n, m) => n + m.tokens, 0);
  const sum = parts.reduce((s, m) => s + m.tokens * m.loss, 0);
  const weights = parts.map((m) => 1 / m.tokens / parts.length);
  return {
    tokens: total, sum,
    mean: total ? sum / total : 0,
    naive: parts.length ? parts.reduce((s, m) => s + m.loss, 0) / parts.length : 0,
    weights,
    ratio: weights.length > 1 ? Math.max(...weights) / Math.min(...weights) : 1
  };
}
