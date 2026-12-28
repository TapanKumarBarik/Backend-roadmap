import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, GUARDS, SCENARIOS, estTokens, halfLife, pyJson, runAgent, runSuccess, sentTokens, stepsWithin } from './genaiAgentGuards.js';

// Expected values are what lesson 07's Program 1, its lab and Program 2 printed.
const scenario = (id) => SCENARIOS.find((s) => s.id === id);
const run = (id, extra = {}) => { const s = scenario(id); return runAgent(s.policy, { ...s.set, ...extra }); };
const row = (r) => [r.stop, r.steps, r.tokensSent, r.seconds.toFixed(1), r.answer];

test('Program 1 table: the seven scenarios, stop reason, steps, estimated tokens sent and seconds', () => {
  assert.deepEqual(row(run('finishes')), ['final_answer', 2, 103, '3.0', 'Pro allows 600 requests per minute; ERR_4092 means the limit was exceeded.']);
  assert.deepEqual(row(run('same_call')), ['repeated_call', 2, 60, '3.0', null]);
  assert.deepEqual(row(run('new_args')), ['no_progress', 3, 54, '3.0', null]);
  assert.deepEqual(row(run('never')), ['max_steps', 6, 526, '7.0', 'Partial answer from what was found: refunds take 7 business days.']);
  assert.deepEqual(row(run('huge')), ['token_budget', 4, 2454, '4.0', null]);
  assert.deepEqual(row(run('failing')), ['error_streak', 3, 46, '3.0', null]);
  assert.deepEqual(row(run('slow')), ['time_budget', 3, 93, '36.0', null]);
});

test('lab step 1: repeat_limit 2, 3, 5 on the same-question policy', () => {
  const r = (limit) => runAgent('same_call', { repeatLimit: limit });
  assert.deepEqual([r(2).stop, r(2).steps, r(2).tokensSent], ['repeated_call', 1, 27]);
  assert.deepEqual([r(3).stop, r(3).steps, r(3).tokensSent], ['repeated_call', 2, 60]);
  assert.deepEqual([r(5).stop, r(5).steps, r(5).tokensSent], ['no_progress', 3, 60]);
});

test('lab step 2: three empty searches stop the patient run at stall_limit 3 and let it finish at 4', () => {
  const a = runAgent('patient', { stallLimit: 3 });
  assert.deepEqual([a.stop, a.steps, a.answer], ['no_progress', 3, null]);
  const b = runAgent('patient', { stallLimit: 4 });
  assert.deepEqual([b.stop, b.steps, b.answer], ['final_answer', 4, 'Found it after 4 searches.']);
});

test('lab step 3: max_seconds 30, 60 and 100 with 12 s a step', () => {
  const r = (secs) => runAgent('never_done', { stepSeconds: 12, maxSeconds: secs });
  assert.deepEqual([r(30).stop, r(30).steps, r(30).seconds, !!r(30).answer], ['time_budget', 3, 36, false]);
  assert.deepEqual([r(60).stop, r(60).steps, r(60).seconds, !!r(60).answer], ['time_budget', 5, 60, false]);
  assert.deepEqual([r(100).stop, r(100).steps, r(100).seconds, !!r(100).answer], ['max_steps', 6, 84, true]);
});

test('predict check: new_args_same_result with repeat_limit 2 stops on no_progress after 3 calls; with stall_limit 10 it reaches max_steps after 6 (the program gives 280 tokens; the lesson text says 232)', () => {
  const a = runAgent('new_args_same_result', { repeatLimit: 2 });
  assert.deepEqual([a.stop, a.steps, a.tokensSent], ['no_progress', 3, 54]);
  const b = runAgent('new_args_same_result', { stallLimit: 10 });
  assert.deepEqual([b.stop, b.steps, b.answer], ['max_steps', 6, 'I could not finish.']);
  assert.equal(b.tokensSent, 280);
});

test('the frames: one per model turn, with the guard that ended the run marked fired and the ones after it skipped', () => {
  const r = run('failing');
  assert.equal(r.frames.length, 3);
  const last = r.frames[2];
  assert.deepEqual(last.guards.map((g) => [g.id, g.state, g.value, g.limit]), [['repeated_call', 'ok', 1, 3], ['error_streak', 'fired', 3, 3], ['no_progress', 'skipped', null, null], ['token_budget', 'skipped', null, null], ['time_budget', 'skipped', null, null], ['max_steps', 'skipped', null, null]]);
  assert.equal(last.observation, 'ERROR HTTP 503');
  const repeated = run('same_call');
  assert.equal(repeated.frames.at(-1).guards[0].state, 'fired');
  assert.equal(repeated.frames.at(-1).observation, null, 'the third identical call is refused before it runs');
  const never = run('never');
  assert.equal(never.frames.length, 7, 'six tool turns and the extra turn with no tools');
  assert.equal(never.frames.at(-1).must, true);
  assert.equal(never.frames.at(-1).guards.find((g) => g.id === 'max_steps').state, 'fired');
  assert.deepEqual(GUARDS, ['repeated_call', 'error_streak', 'no_progress', 'token_budget', 'time_budget', 'max_steps']);
  const huge = run('huge');
  assert.equal(huge.frames.at(-1).guards.find((g) => g.id === 'token_budget').state, 'fired');
  assert.equal(DEFAULTS.maxTokens, 2000);
});

test('the ports of Python helpers: len // 4, json.dumps separators, and the search tool', () => {
  assert.equal(estTokens(''), 1);
  assert.equal(estTokens('abcdefgh'), 2);
  assert.equal(pyJson({ query: 'refund window' }), '{"query": "refund window"}');
  assert.equal(pyJson({ b: 1, a: 'x' }, true), '{"a": "x", "b": 1}');
  const obs = run('finishes').frames[0].observation;
  assert.equal(obs, 'd1: The Brindle API allows 600 requests per minute on the Pro plan.');
});

test('Program 2 (a): p to the n at p = 0.99, 0.95, 0.90 and the half-life steps 14 and 7', () => {
  const printed = { 0.99: ['0.990', '0.951', '0.904', '0.818', '0.740'], 0.95: ['0.950', '0.774', '0.599', '0.358', '0.215'], 0.9: ['0.900', '0.590', '0.349', '0.122', '0.042'] };
  for (const [p, cells] of Object.entries(printed)) assert.deepEqual([1, 5, 10, 20, 30].map((n) => runSuccess(Number(p), n).toFixed(3)), cells);
  assert.equal(halfLife(0.95), 14);
  assert.equal(halfLife(0.9), 7);
});

test('Program 2 (b): tokens sent by n steps (S = 400, d = 150), the 20,000-token budget buys 14 steps and 18 with d = 75', () => {
  assert.deepEqual([1, 5, 10, 20, 40].map((n) => sentTokens(400, 150, n)), [400, 3500, 10750, 36500, 133000]);
  assert.deepEqual([1, 5, 10, 20, 40].map((n) => (sentTokens(400, 150, n) / (400 + n * 150)).toFixed(1)), ['0.7', '3.0', '5.7', '10.7', '20.8']);
  assert.equal(stepsWithin(400, 150, 20000), 14);
  assert.equal(sentTokens(400, 150, 15), 21750, 'step 15 would bring the total to 21,750');
  assert.equal(stepsWithin(400, 75, 20000), 18);
});
