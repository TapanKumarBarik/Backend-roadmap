import { LETTER_MODELS, SYMBOLS } from './letterModels.js';

export const LANGUAGES = Object.keys(LETTER_MODELS);

/** The text as the models saw it: lowercase, accents removed, everything that is not a to z becomes one space. */
export function normalize(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, ' ').trim();
}

/** Relative frequency of each of the 27 symbols in the text (all zeros for an empty text). */
export function distribution(text) {
  const counts = new Array(SYMBOLS.length).fill(0);
  for (const ch of normalize(text)) counts[SYMBOLS.indexOf(ch)] += 1;
  const total = counts.reduce((a, b) => a + b, 0);
  return { counts, total, p: counts.map((c) => (total ? c / total : 0)) };
}

export const entropy = (p) => -p.reduce((s, v) => (v > 0 ? s + v * Math.log2(v) : s), 0);
export const crossEntropy = (p, q) => -p.reduce((s, v, i) => (v > 0 ? s + v * Math.log2(q[i]) : s), 0);

/** Entropy, and for every language the cross-entropy and KL divergence of the text's letters under that language's model, plus the best match. */
export function analyse(text) {
  const { p, total } = distribution(text);
  const h = entropy(p);
  const models = LANGUAGES.map((name) => {
    const ce = crossEntropy(p, LETTER_MODELS[name]);
    return { name, ce, kl: ce - h };
  });
  const best = total ? models.reduce((a, b) => (b.ce < a.ce ? b : a)) : null;
  return { total, p, h, models, best };
}

/** For one language, each symbol's share of the KL divergence: p log2(p / q). The largest terms are the letters the model finds surprising. */
export function klTerms(p, name) {
  const q = LETTER_MODELS[name];
  return SYMBOLS.split('').map((ch, i) => ({ ch, term: p[i] > 0 ? p[i] * Math.log2(p[i] / q[i]) : 0, p: p[i], q: q[i] }));
}
