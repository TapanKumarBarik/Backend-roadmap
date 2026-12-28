import test from 'node:test';
import assert from 'node:assert/strict';
import { MEMORIES, QUESTIONS, neededRank, search } from './genaiAgentMemory.js';

// The expected lines are what Program 1 and the lab of lesson 11 printed ("score 2.29 (cos 0.54 rel 0.80 rec 0.89 imp 0.6) [maya, 24h old] ...").
const show = (hits) => hits.map((h) => `score ${h.score.toFixed(2)} (cos ${h.cos.toFixed(2)} rel ${h.rel.toFixed(2)} rec ${h.rec.toFixed(2)} imp ${h.imp.toFixed(1)}) [${h.memory.user}, ${String(h.memory.age).padStart(4)}h old] ${h.memory.text}`);

test('Q1, all three weights 1, Maya only, top 3: fish, the weather note, then the peanut allergy', () => {
  assert.deepEqual(show(search('avoid').slice(0, 3)), [
    'score 2.29 (cos 0.54 rel 0.80 rec 0.89 imp 0.6) [maya,   24h old] Maya now eats fish but no other meat.',
    'score 1.60 (cos 0.49 rel 0.64 rec 0.86 imp 0.1) [maya,   30h old] Maya asked about the weather in Goa on Tuesday.',
    'score 1.57 (cos 0.41 rel 0.35 rec 0.22 imp 1.0) [maya,  300h old] Maya is allergic to peanuts and carries an epinephrine pen.'
  ]);
});

test('Q1, relevance only: the allergy is not in the top three', () => {
  assert.deepEqual(show(search('avoid', { weights: [1, 0, 0] }).slice(0, 3)), [
    'score 1.00 (cos 0.60 rel 1.00 rec 0.00 imp 0.5) [maya, 4000h old] Maya was vegetarian last year.',
    'score 0.80 (cos 0.54 rel 0.80 rec 0.89 imp 0.6) [maya,   24h old] Maya now eats fish but no other meat.',
    'score 0.64 (cos 0.49 rel 0.64 rec 0.86 imp 0.1) [maya,   30h old] Maya asked about the weather in Goa on Tuesday.'
  ]);
});

test('Q2: relevance only puts fish and "was vegetarian" two points apart; with the three terms the old fact falls to third', () => {
  assert.deepEqual(show(search('meat', { weights: [1, 0, 0] }).slice(0, 3)), [
    'score 1.00 (cos 0.81 rel 1.00 rec 0.89 imp 0.6) [maya,   24h old] Maya now eats fish but no other meat.',
    'score 0.93 (cos 0.79 rel 0.93 rec 0.00 imp 0.5) [maya, 4000h old] Maya was vegetarian last year.',
    'score 0.29 (cos 0.53 rel 0.29 rec 0.22 imp 1.0) [maya,  300h old] Maya is allergic to peanuts and carries an epinephrine pen.'
  ]);
  assert.deepEqual(show(search('meat').slice(0, 3)), [
    'score 2.49 (cos 0.81 rel 1.00 rec 0.89 imp 0.6) [maya,   24h old] Maya now eats fish but no other meat.',
    'score 1.51 (cos 0.53 rel 0.29 rec 0.22 imp 1.0) [maya,  300h old] Maya is allergic to peanuts and carries an epinephrine pen.',
    'score 1.43 (cos 0.79 rel 0.93 rec 0.00 imp 0.5) [maya, 4000h old] Maya was vegetarian last year.'
  ]);
});

test('Q3: without a namespace Liam\'s dog is first (cos 0.53 against 0.52); restricted to Maya the answer is Biscuit', () => {
  assert.deepEqual(show(search('dog', { weights: [1, 0, 0], onlyUser: false }).slice(0, 2)), [
    'score 1.00 (cos 0.53 rel 1.00 rec 0.22 imp 0.5) [liam,  300h old] Liam\'s dog is called Max and is a poodle.',
    'score 0.98 (cos 0.52 rel 0.98 rec 0.37 imp 0.5) [maya,  200h old] Maya\'s dog is called Biscuit and is a beagle.'
  ]);
  assert.deepEqual(show(search('dog', { weights: [1, 0, 0] }).slice(0, 2)), [
    'score 1.00 (cos 0.52 rel 1.00 rec 0.37 imp 0.5) [maya,  200h old] Maya\'s dog is called Biscuit and is a beagle.',
    'score 0.38 (cos 0.18 rel 0.38 rec 0.22 imp 1.0) [maya,  300h old] Maya is allergic to peanuts and carries an epinephrine pen.'
  ]);
});

test('lab step 1: where the peanut allergy ranks of 8 for five weight settings (6, 3, 3, 1, 1) and the top three of each', () => {
  const names = (hits) => hits.slice(0, 3).map((h) => h.memory.text.slice(0, 34)).join(' | ');
  const cases = [
    [[1, 0, 0], 6, 'Maya was vegetarian last year. | Maya now eats fish but no other me | Maya asked about the weather in Go'],
    [[1, 1, 1], 3, 'Maya now eats fish but no other me | Maya asked about the weather in Go | Maya is allergic to peanuts and ca'],
    [[1, 0, 1], 3, 'Maya was vegetarian last year. | Maya now eats fish but no other me | Maya is allergic to peanuts and ca'],
    [[1, 0, 2], 1, 'Maya is allergic to peanuts and ca | Maya was vegetarian last year. | Maya now eats fish but no other me'],
    [[1, 1, 3], 1, 'Maya is allergic to peanuts and ca | Maya now eats fish but no other me | Maya was vegetarian last year.']
  ];
  for (const [weights, rank, top] of cases) {
    assert.deepEqual(neededRank('avoid', { weights }), { rank, of: 8 }, `weights ${weights}`);
    assert.equal(names(search('avoid', { weights })), top, `weights ${weights}`);
  }
});

test('the predict check: with "was vegetarian" at importance 7, decay 0.995 still puts fish first, and decay 1.0 puts "was vegetarian" first', () => {
  const importance = { 4: 7 };
  const top2 = (decay) => search('meat', { decay, importance }).slice(0, 2).map((h) => h.memory.text.slice(0, 34));
  assert.deepEqual(top2(0.995), ['Maya now eats fish but no other me', 'Maya was vegetarian last year.']);
  assert.deepEqual(top2(1.0), ['Maya was vegetarian last year.', 'Maya now eats fish but no other me']);
});

test('the data: eleven memories, three questions, a cosine for every pair, the needed memory exists', () => {
  assert.equal(MEMORIES.length, 11);
  for (const q of QUESTIONS) { assert.equal(q.cos.length, 11); assert.ok(MEMORIES[q.needed]); }
  assert.equal(search('avoid', { onlyUser: false }).length, 11);
  assert.equal(search('avoid').length, 8);
});
