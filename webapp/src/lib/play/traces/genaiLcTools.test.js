import test from 'node:test';
import assert from 'node:assert/strict';
import { ARTIFACT_RUNS, CASES, HANDLERS, ORDERS, ORDER_SCHEMA, orderStatus, pyRepr, runCase } from './genaiLcTools.js';

// The expected text is what lesson 08's Program 2 and Program 3 printed (a scripted model writes each call; the tool node, the validation and ToolRuntime are the framework's), and its lab's step 1.

const row = (id, opts) => { const r = runCase(id, opts); return r.outcome === 'raised' ? ['RAISED', r.error] : [r.status, r.content]; };

test('Program 2: the seven calls, run as user u1', () => {
  assert.deepEqual(row(1), ['success', '2 widgets, shipped']);
  assert.deepEqual(row(2), ['success', 'no such order for this user']);
  assert.deepEqual(row(3), ['success', 'no such order for this user']);
  assert.deepEqual(row(4), ['error', "Error invoking tool 'order_status_legacy' with kwargs {'order_id': 'B200', 'user_id': 'u2'} with error:\n user_id: Field required\n Please fix the error and try again."]);
  assert.deepEqual(row(5), ['RAISED', 'ZeroDivisionError: float division by zero']);
  assert.deepEqual(row(6), ['error', "Error invoking tool 'divide' with kwargs {'a': 'one', 'b': 2} with error:\n a: Input should be a valid number, unable to parse string as a number\n Please fix the error and try again."]);
  assert.deepEqual(row(7), ['error', 'Error: shell is not a valid tool, try one of [divide].']);
});

test('the schema the model was shown holds only order_id, whatever the model wrote into the call', () => {
  assert.equal(ORDER_SCHEMA, '{"properties": {"order_id": {"type": "string"}}, "required": ["order_id"], "type": "object"}');
  assert.deepEqual(JSON.parse(ORDER_SCHEMA).required, ['order_id']);
  assert.deepEqual(Object.keys(JSON.parse(ORDER_SCHEMA).properties), ['order_id']);
  assert.deepEqual(CASES.map((c) => c.id), [1, 2, 3, 4, 5, 6, 7]);
});

test('the user comes from the runtime: a user_id in the call changes nothing (case 3), and the other user sees the other order', () => {
  assert.equal(orderStatus('u1', 'A100'), '2 widgets, shipped');
  assert.equal(orderStatus('u2', 'A100'), 'no such order for this user');
  assert.deepEqual(row(1, { user: 'u2' }), ['success', 'no such order for this user']);
  assert.deepEqual(row(2, { user: 'u2' }), ['success', '9 gears, pending']);
  assert.deepEqual(row(3, { user: 'u1' }), row(2, { user: 'u1' }));
  assert.deepEqual(Object.keys(ORDERS), ['u1', 'u2']);
});

test('Program 3: a tool that raises ends the run by default; a catching middleware and a ToolException turn it into a message and the run goes on to 0.25', () => {
  assert.deepEqual(HANDLERS, ['default', 'middleware', 'toolexception']);
  assert.equal(runCase(5, { handler: 'default' }).outcome, 'raised');
  const mw = runCase(5, { handler: 'middleware' });
  assert.deepEqual([mw.outcome, mw.status, mw.content], ['message', 'error', 'Tool error: ZeroDivisionError: float division by zero']);
  assert.deepEqual(mw.next, { status: 'success', content: '0.25', final: 'final: 0.25' });
  const te = runCase(5, { handler: 'toolexception' });
  assert.deepEqual([te.outcome, te.status, te.content], ['message', 'error', 'b must not be 0; call again with a non-zero b']);
  assert.equal(te.next.final, 'final: 0.25');
});

test('a handler does not change the calls that were not the tool\'s fault: they were messages already', () => {
  for (const id of [1, 2, 3, 4, 6, 7]) for (const handler of HANDLERS) assert.deepEqual(runCase(id, { handler }), runCase(id), `case ${id} with ${handler}`);
});

test('the call is shown the way Python prints it', () => {
  assert.equal(pyRepr({ order_id: 'B200', user_id: 'u2' }), "{'order_id': 'B200', 'user_id': 'u2'}");
  assert.equal(pyRepr({ a: 1, b: 0 }), "{'a': 1, 'b': 0}");
});

test('lab step 1: the second model call is 836, 3,620 and 6,404 tokens inline for 26, 113 and 200 rows, and 11 tokens as an artifact each time', () => {
  assert.deepEqual(ARTIFACT_RUNS.map((r) => [r.minQty, r.rows, r.inline, r.artifact]), [[20, 26, 836, 11], [10, 113, 3620, 11], [0, 200, 6404, 11]]);
});
