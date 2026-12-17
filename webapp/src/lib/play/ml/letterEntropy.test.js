import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, analyse, crossEntropy, distribution, entropy, klTerms, normalize } from './letterEntropy.js';
import { LETTER_MODELS, SYMBOLS } from './letterModels.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

const SAMPLES = {
  English: 'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do',
  German: 'Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheueren Ungeziefer verwandelt.',
  French: "Phileas Fogg, esq., l'un des membres les plus singuliers et les plus remarqués du Reform-Club de Londres",
  Spanish: 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero'
};

test('each model sums to 1 over the 27 symbols', () => {
  for (const name of LANGUAGES) near(LETTER_MODELS[name].reduce((a, b) => a + b, 0), 1, 2e-5, name);
  assert.equal(SYMBOLS.length, 27);
});

test('normalising strips accents and punctuation, and runs of non-letters become one space', () => {
  assert.equal(normalize("Fogg, esq., l'un"), 'fogg esq l un');
  assert.equal(normalize('Träumen ÄÖÜ'), 'traumen aou');
});

test('the uniform alphabet has an entropy of log2(27) and one repeated letter has 0', () => {
  near(entropy(distribution(' abcdefghijklmnopqrstuvwxyz').p.map(() => 1 / 27)), Math.log2(27), 1e-12, 'uniform');
  near(analyse('zzzzzzzz').h, 0, 1e-12, 'one letter');
});

test('cross-entropy is entropy plus KL, and KL is not negative', () => {
  for (const text of Object.values(SAMPLES)) {
    const a = analyse(text);
    for (const m of a.models) { near(m.ce, a.h + m.kl, 1e-12, `${m.name} identity`); assert.ok(m.kl > -1e-12, `${m.name} KL >= 0`); }
  }
});

test('the best-matching language of each opening sentence is its own, as in the lesson', () => {
  for (const [name, text] of Object.entries(SAMPLES)) assert.equal(analyse(text).best.name, name, name);
});

test('the KL terms add up to the KL, and an empty text has no best language', () => {
  const a = analyse(SAMPLES.German);
  near(klTerms(a.p, 'English').reduce((s, t) => s + t.term, 0), a.models.find((m) => m.name === 'English').kl, 1e-12, 'sum of terms');
  assert.equal(analyse('123 !!').best, null);
  near(crossEntropy(a.p, LETTER_MODELS.German), a.models.find((m) => m.name === 'German').ce, 1e-12, 'helper');
});

test('the alphabet once has the entropy of 26 equal symbols, log2(26)', () => {
  near(analyse('abcdefghijklmnopqrstuvwxyz').h, Math.log2(26), 1e-12, 'alphabet');
});
