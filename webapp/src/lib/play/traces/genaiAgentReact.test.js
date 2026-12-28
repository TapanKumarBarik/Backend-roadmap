import test from 'node:test';
import assert from 'node:assert/strict';
import { RECORDED, callInput, charsByKind, observationPart, prefillTotal, projected, run } from './genaiAgentReact.js';

// The expected text is what Program 1 of lesson 02 printed (scripted policy, no model); the character counts of the three prompts come from running the lesson's react.py on this machine.

const PRINTED = `Question: In which town was the founder of Tessara Optics born?
Thought: I need the founder of Tessara Optics first.
Action: search[Tessara Optics]
Observation: Tessara Optics is a maker of lenses. It was founded in 1961 by Ines Valdor. Its head office is in Pelmoor. It employs about 400 people. It makes camera lenses and lab microscopes.
Thought: The founder is Ines Valdor. Now find where she was born.
Action: search[Ines Valdor]
Observation: Ines Valdor was an engineer. She was born in 1931 in Karvel. She studied optics at the Western Institute. She founded Tessara Optics in 1961. She died in 2009.
Thought: She was born in Karvel in 1931, which answers the question.
Action: finish[Karvel]
`;

test('Program 1: the run is COMPLETED with Karvel in 3 steps and the text is the lesson\'s output, line for line', () => {
  const r = run();
  assert.deepEqual([r.status, r.answer, r.calls.length], ['COMPLETED', 'Karvel', 3]);
  assert.equal(r.text, PRINTED);
});

test('the three calls: two searches then finish; each call was sent the whole text so far (64, 341 and 608 characters in react.py)', () => {
  const r = run();
  assert.deepEqual(r.calls.map((c) => [c.tool, c.arg]), [['search', 'Tessara Optics'], ['search', 'Ines Valdor'], ['finish', 'Karvel']]);
  assert.deepEqual(r.calls.map((c) => c.sent.length), [64, 341, 608]);
  assert.equal(r.calls[2].observation, null);
  assert.ok(r.calls[1].sent.startsWith(r.calls[0].sent), 'every call re-reads the one before');
  assert.equal(r.calls[0].observation.startsWith('Tessara Optics is a maker of lenses.'), true);
});

test('a completion that writes its own Observation is cut at the first one (Program 2, stop on): Karvel in 3 steps', () => {
  const r = run('In which town was the founder of Tessara Optics born?', (prompt) => (prompt.includes('Observation:')
    ? (prompt.includes('born in 1931 in Karvel') ? 'Thought: She was born in Karvel in 1931, which answers the question.\nAction: finish[Karvel]' : 'Thought: The founder is Ines Valdor. Now find where she was born.\nAction: search[Ines Valdor]')
    : 'Thought: I need the founder first.\nAction: search[Tessara Optics]\nObservation: Tessara Optics was founded by Marek Dolan, born in Nowhere.\nThought: Done.\nAction: finish[Nowhere]'));
  assert.deepEqual([r.status, r.answer, r.calls.length], ['COMPLETED', 'Karvel', 3]);
  assert.ok(!r.text.includes('Marek Dolan'));
});

test('Step 3 of the lesson: the recorded tokens of the final prompt add up to 203 and the observations are 55%', () => {
  assert.equal(RECORDED.Question + RECORDED.Thought + RECORDED.Action + RECORDED.Observation, RECORDED.all);
  assert.equal(Math.round((RECORDED.Observation / RECORDED.all) * 100), 55);
  const c = charsByKind(run().text);
  assert.equal(c.Question + c.Thought + c.Action + c.Observation, run().text.length);
});

test('Program 3: total input tokens and the observation part for k = 4 and 8, O = 40, 150, 400, 1000', () => {
  const printed = { '4 40': [2300, 400, 17], '4 150': [3400, 1500, 44], '4 400': [5900, 4000, 68], '4 1000': [11900, 10000, 84], '8 40': [5580, 1440, 26], '8 150': [9540, 5400, 57], '8 400': [18540, 14400, 78], '8 1000': [40140, 36000, 90] };
  for (const [key, [total, obs, share]] of Object.entries(printed)) {
    const [k, O] = key.split(' ').map(Number);
    assert.equal(prefillTotal(k, O), total, key);
    assert.equal(observationPart(k, O), obs, key);
    assert.equal(observationPart(k, O), (O * k * (k + 1)) / 2);
    assert.equal(Math.round((obs / total) * 100), share, key);
  }
});

test('Program 3: cutting each observation to 150 tokens takes an 8-step run from 18,540 to 9,540 (49%) and from 40,140 to 9,540 (76%)', () => {
  assert.deepEqual([prefillTotal(8, 400), projected(8, 400, 150)], [18540, 9540]);
  assert.deepEqual([prefillTotal(8, 1000), projected(8, 1000, 150)], [40140, 9540]);
  assert.equal(Math.round((1 - projected(8, 400, 150) / prefillTotal(8, 400)) * 100), 49);
  assert.equal(Math.round((1 - projected(8, 1000, 150) / prefillTotal(8, 1000)) * 100), 76);
  assert.equal(callInput(0, 150), 300);
});
