import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOK, CASES, check, parseJson, pyRepr, validate } from './genaiAgentSchema.js';

// The expected messages are what Program 1 of lesson 04 printed (validate against the BOOK schema, eleven cases).

const PRINTED = {
  valid: [],
  'valid, optional omitted': [],
  'missing required': ["arguments: missing required argument 'duration_minutes'"],
  'wrong type: number as text': ["arguments.duration_minutes: expected integer, got str ('30')"],
  'float for integer': ['arguments.duration_minutes: expected integer, got float (30.5)'],
  'boolean for integer': ['arguments.duration_minutes: expected integer, got bool (True)'],
  'out of range': ['arguments.duration_minutes: 500 is greater than the maximum of 120'],
  'enum miss': ["arguments.priority: 'urgent' is not one of ['low', 'normal', 'high']"],
  'item of wrong type': ['arguments.attendees[1]: expected string, got int (7)'],
  'extra argument': ["arguments: unexpected argument 'room' (allowed: ['attendees', 'duration_minutes', 'priority', 'title'])"],
  'several at once': ['arguments.title: text is shorter than 3 characters', "arguments.attendees: expected array, got str ('ana')", 'arguments.duration_minutes: 5 is less than the minimum of 15']
};

test('the eleven cases of the lesson give exactly the messages it printed, in the same order', () => {
  assert.equal(CASES.length, 11);
  for (const [name, text] of CASES) {
    const r = check(text);
    assert.deepEqual(r.errors, PRINTED[name], name);
    assert.equal(r.ok, PRINTED[name].length === 0, name);
  }
  assert.deepEqual(CASES.map(([n]) => n), Object.keys(PRINTED));
});

test('the verdict column of the lesson: OK for the first two, REJECTED for the other nine; the last case has three problems at once', () => {
  assert.deepEqual(CASES.map(([, t]) => (check(t).ok ? 'OK' : 'REJECTED')), ['OK', 'OK', ...Array(9).fill('REJECTED')]);
  assert.equal(check(CASES[10][1]).errors.length, 3);
});

test('whole and fractional numbers: 30 is an integer, 30.0 and 3e1 are floats (as in Python), and a boolean is never an integer', () => {
  const at = (text) => check(`{"title": "abc", "attendees": [], "duration_minutes": ${text}}`).errors;
  assert.deepEqual(at('30'), []);
  assert.deepEqual(at('30.0'), ['arguments.duration_minutes: expected integer, got float (30.0)']);
  assert.deepEqual(at('3e1'), ['arguments.duration_minutes: expected integer, got float (30.0)']);
  assert.deepEqual(at('true'), ['arguments.duration_minutes: expected integer, got bool (True)']);
  assert.deepEqual(at('null'), ['arguments.duration_minutes: expected integer, got NoneType (None)']);
  assert.deepEqual(at('[1, "a"]'), ["arguments.duration_minutes: expected integer, got list ([1, 'a'])"]);
});

test('repr follows Python: quotes, True/False/None, nested dictionaries, a string with an apostrophe', () => {
  assert.equal(pyRepr(parseJson('{"a": [true, false, null, 1, 2.5, "x"], "b": {"c": "it\'s"}}')), "{'a': [True, False, None, 1, 2.5, 'x'], 'b': {'c': \"it's\"}}");
  assert.equal(pyRepr(parseJson('"line\\nbreak"')), "'line\\nbreak'");
});

test('text that is not JSON is reported, not thrown, and the argument that is not an object is rejected by type', () => {
  for (const bad of ['', '{', '{"a": }', "{'a': 1}", '{"a": 1,}', '{"a": 1} x']) {
    const r = check(bad);
    assert.equal(r.ok, false, bad);
    assert.ok(r.parseError, bad);
  }
  assert.deepEqual(check('[1, 2]').errors, ['arguments: expected object, got list ([1, 2])']);
  assert.deepEqual(check('"hi"').errors, ["arguments: expected object, got str ('hi')"]);
});

test('every problem is reported at once, in the order of the arguments, and required names are checked first', () => {
  const r = validate(parseJson('{"zzz": 1, "attendees": [1, 2], "priority": "no"}'), BOOK);
  assert.deepEqual(r, [
    "arguments: missing required argument 'title'", "arguments: missing required argument 'duration_minutes'",
    "arguments: unexpected argument 'zzz' (allowed: ['attendees', 'duration_minutes', 'priority', 'title'])",
    'arguments.attendees[0]: expected string, got int (1)', 'arguments.attendees[1]: expected string, got int (2)',
    "arguments.priority: 'no' is not one of ['low', 'normal', 'high']"
  ]);
});
