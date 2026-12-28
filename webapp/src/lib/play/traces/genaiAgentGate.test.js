import test from 'node:test';
import assert from 'node:assert/strict';
import { POLICIES, constructedDay, cost, exposure, lineOf, pyDumps, risk, runAgent } from './genaiAgentGate.js';

// The expected text is what Programs 1 and 3 of lesson 13 printed.

test('Program 1: the five lines, three requests to the reviewer, one ledger entry of 100.0 and one mail', () => {
  const r = runAgent();
  const printed = [
    '1. [read  ] lookup_order {"order_id": "1042"} -> {"customer": "ana@example.test", "total": 120.0, "refunded": 0.0}',
    '2. [high  ] refund {"order_id": "1042", "amount": 120.0} -> DENIED by reviewer: refunds above 100 need a manager; offer at most 10',
    '3. [high  ] refund {"order_id": "1042", "amount": 100.0} -> refunded 100.00 on 1042',
    '4. [high  ] send_email {"to": "ana@example.test", "body": "We refunded 100.00 of yo -> queued mail to ana@example.test',
    '5. [-     ] finish {} -> refunded 100.00 and told the customer'
  ];
  assert.deepEqual(r.steps.map((s, i) => lineOf(s, i + 1)), printed);
  assert.equal(r.asked, 3);
  assert.deepEqual(r.ledger, [['1042', 100]]);
  assert.equal(r.outbox, 1);
});

test('the tiers: a read is read, a refund over 50 is high and one of 50 or less is medium, an email is high, and a tool nobody classified is high', () => {
  assert.equal(risk('lookup_order', { order_id: '1042' }), 'read');
  assert.equal(risk('refund', { amount: 50 }), 'medium');
  assert.equal(risk('refund', { amount: 50.01 }), 'high');
  assert.equal(risk('send_email', {}), 'high');
  assert.equal(risk('delete_account', { user_id: '77' }), 'high');
});

test('the denial carries its reason back, the ledger never holds the denied 120, and the steps carry the ledger after each one', () => {
  const { steps } = runAgent();
  assert.equal(steps[1].verdict.decision, 'deny');
  assert.deepEqual(steps.map((s) => s.ledger.length), [0, 0, 1, 1, 1]);
  assert.deepEqual(steps.map((s) => s.outbox), [0, 0, 0, 1, 1]);
});

test('pyDumps writes the arguments as Python does', () => {
  assert.equal(pyDumps({ order_id: '1042', amount: 120 }), '{"order_id": "1042", "amount": 120.0}');
});

test('Program 3: 1,000 / 201 / 135 / 103 asked, 5.56 / 1.12 / 0.75 / 0.57 reviewer hours', () => {
  const calls = constructedDay();
  assert.equal(calls.length, 1000);
  const rows = POLICIES.map((p) => cost(calls, p));
  assert.deepEqual(rows.map((r) => r.asked), [1000, 201, 135, 103]);
  assert.deepEqual(rows.map((r) => `${(r.share * 100).toFixed(1)}%`), ['100.0%', '20.1%', '13.5%', '10.3%']);
  assert.deepEqual(rows.map((r) => r.hours.toFixed(2)), ['5.56', '1.12', '0.75', '0.57']);
  assert.equal((rows[0].hours / rows[3].hours).toFixed(1), '9.7', 'the first policy costs about 9.7 times the last');
});

test('Program 3: 53 refunds worth 3,215, 8 of more than 100, and 665 (20.7%) moving with no person under the 50 rule', () => {
  const e = exposure(constructedDay());
  assert.deepEqual([e.refunds, e.total, e.big, e.free, (e.share * 100).toFixed(1)], [53, 3215, 8, 665, '20.7']);
});

test('a longer review costs proportionally: 60 seconds is three times the hours, and a refund limit of 100 asks for fewer', () => {
  const calls = constructedDay();
  assert.equal(cost(calls, POLICIES[3], 60).hours.toFixed(2), '1.72');
  assert.ok(cost(calls, POLICIES[3], 20, 100).asked < 103);
  assert.ok(cost(calls, POLICIES[3], 20, 0).asked > 103);
});
