import test from 'node:test';
import assert from 'node:assert/strict';
import { contribution, experiments, investigate } from './ragWorkshop.js';

test('the July case separates query, condition, deadline and refund timing', () => {
  assert.deepEqual(investigate().eligible, ['A', 'B', 'C', 'D', 'E']);
  assert.deepEqual(investigate().selected, ['B']);
  assert.equal(investigate().mode, 'outside');
  assert.equal(investigate(undefined, 'opened', 14).mode, 'inside');
  assert.equal(investigate(undefined, 'opened', 15).mode, 'outside');
  assert.equal(investigate('unopened headphones', 'unopened', 30).mode, 'inside');
  assert.equal(investigate('unopened headphones', 'unopened', 31).mode, 'outside');
  assert.equal(investigate(undefined, 'unknown').mode, 'clarify');
  const r = investigate(undefined, 'opened', 15, false, true);
  assert.deepEqual(r.selected, ['B', 'C']);
  assert.match(r.prompt, /No bank posting date/);
  assert.doesNotMatch(r.prompt, /\[[AFG]\]/);
});

test('missing evidence cannot be filled by a different edition or condition', () => {
  for (const query of ['refund', '', '!!!', 'January', 'staff training']) {
    assert.equal(investigate(query).mode, 'abstain');
  }
  assert.equal(investigate(undefined, 'opened', 18, true).mode, 'abstain');
  assert.equal(investigate('headphones', 'opened', 18, false, false, 1).mode, 'abstain');
  assert.equal(investigate('headphones', 'opened', 18, false, false, 2).mode, 'outside');
  assert.deepEqual(investigate('refund', 'opened', 18, true, true).selected, ['C']);
});

test('BM25 uses distinct query terms and saturates repeated document matches', () => {
  assert.deepEqual(investigate('OPENED! opened').ranked, investigate('opened').ranked);
  assert.equal(contribution(5, 1, 1, 1), Math.log(4));
  assert.ok(contribution(5, 1, 2, 1) < 2 * Math.log(4));
  assert.ok(contribution(5, 1, 1, 1) > contribution(5, 5, 1, 1));
});

test('paper mixtures, evaluation cutoffs and trace diagnostics', () => {
  const labs = Object.fromEntries(experiments.map(item => [item.name, item.run]));
  assert.deepEqual(labs.Paper(100).bars[0][1], labs.Paper(100).bars[1][1]);
  assert.equal(labs.Evaluation(3, false).bars[0][1], 0.75);
  assert.equal(labs.Trace('Missing B').answer, 'Corpus');
  assert.equal(labs.Trace('Wrong citation').answer, 'Writer');
  assert.equal(labs.Trace('Cutoff').answer, 'Retrieval');
  for (const item of experiments) {
    for (const side of [2, 3]) {
      const values = item.controls.map(spec => typeof spec[1] === 'boolean' ? side === 2 :
        Array.isArray(spec[2]) ? spec[2].at(side === 2 ? 0 : -1) : spec[2] === 'text' ? '' : spec[side]);
      assert.doesNotMatch(JSON.stringify(item.run(...values)), /NaN|Infinity|null|undefined/);
    }
  }
});
