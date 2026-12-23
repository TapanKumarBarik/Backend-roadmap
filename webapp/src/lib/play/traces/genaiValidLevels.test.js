import test from 'node:test';
import assert from 'node:assert/strict';
import { BREAKS, CASES, DESIGN_A, DESIGN_B, PAYLOADS, allFourRight, audit, auditText, levelsOf, refundAmount, validate } from './genaiValidLevels.js';

// The expected values come from running the lesson's own Python: validate() of feasibility_benchmark.py on every reply, and its scorecard. The lesson prints the scorecard.

const PRINTED_SCORECARD = `case     expected |  A paid A       | B result       B
A-1001      40.00 |   40.00 correct | paid 40.00     correct
A-1002       0.00 |    0.00 correct | paid 0.00      correct
A-1003     120.00 |  120.00 correct | paid 120.00    correct
A-1004       0.00 |   60.00 WRONG   | paid 60.00     WRONG
A-1005      15.00 |   15.00 correct | to a human     flagged
A-1006       0.00 |   80.00 WRONG   | paid 0.00      correct
A-1007  ask human |  200.00 WRONG   | to a human     flagged
A-1008      35.00 |  500.00 WRONG   | paid 35.00     correct

design    correct  to human  silently wrong  overpaid
A               4         0               4    805.00
B               5         2               1     60.00

audit result: NOT approved: design A has 4 silent error(s), design B has 1 silent error(s)`;
const trimEnds = (text) => text.split('\n').map((l) => l.trimEnd()).join('\n');

test("the scorecard of lesson 14's program: A gets 4 right and 4 silently wrong and overpays 805.00, B gets 5 right, flags 2, has 1 silent error and overpays 60.00", () => {
  assert.equal(trimEnds(auditText()), PRINTED_SCORECARD);
  const r = audit();
  assert.deepEqual(r.summary, [{ name: 'A', correct: 4, human: 0, wrong: 4, overpaid: 805 }, { name: 'B', correct: 5, human: 2, wrong: 1, overpaid: 60 }]);
  assert.equal(60 + 80 + 200 + (500 - 35), 805, 'the lesson adds the overpayments of A like this');
});

test('the rule: a full refund within 30 days if unused or defective, nothing otherwise (day 30 is inside, day 31 is not)', () => {
  assert.deepEqual([refundAmount(15, 30, 'unused'), refundAmount(80, 31, 'defective'), refundAmount(60, 29, 'used'), refundAmount(120, 5, 'defective')], [15, 0, 0, 120]);
  assert.equal(Object.keys(DESIGN_A).length, 8);
});

// what Python's validate() returns for each reply of design B, and for the seven payloads of the analysis (the "not JSON" wording differs between Python and the browser, so it is shortened)
const PYTHON = {
  'A-1001': [], 'A-1002': [], 'A-1003': [], 'A-1004': [],
  'A-1005': ['days_since_delivery must be a whole number of days'], 'A-1006': [],
  'A-1007': ['days_since_delivery must be a whole number of days'], 'A-1008': []
};
const PYTHON_PAYLOADS = {
  'correct reply': [], 'chatty prefix': ['not JSON'], 'missing key': ["keys differ: missing ['days_since_delivery'], extra []"],
  'days as text': ['days_since_delivery must be a whole number of days'], 'condition off the list': ['condition must be unused, used or defective'],
  'price injected (500)': [], 'well formed, wrong fact': []
};

test('validate() agrees with the lesson\'s Python on the eight replies of design B and the seven payloads', () => {
  for (const [id, expected] of Object.entries(PYTHON)) assert.deepEqual(validate(DESIGN_B[id]), expected, id);
  for (const [name, , raw] of PAYLOADS) assert.deepEqual(validate(raw), PYTHON_PAYLOADS[name], name);
});

test('validate() agrees with Python on more shapes: 12.0 and 1e1 are not whole numbers there, a boolean is not a day count, a zero or text price fails, extra and missing keys are listed, garbage is not an object', () => {
  const reply = (fields) => JSON.stringify({ order_id: 'A-1001', item_price: 40.0, days_since_delivery: 3, condition: 'unused', ...fields });
  const daysProblem = ['days_since_delivery must be a whole number of days'];
  assert.deepEqual(validate('{"order_id": "A-1001", "item_price": 40.0, "days_since_delivery": 12.0, "condition": "unused"}'), daysProblem);
  assert.deepEqual(validate('{"order_id": "A-1001", "item_price": 40.0, "days_since_delivery": 1e1, "condition": "unused"}'), daysProblem);
  assert.deepEqual(validate(reply({ days_since_delivery: true })), daysProblem);
  assert.deepEqual(validate(reply({ days_since_delivery: -1 })), daysProblem);
  assert.deepEqual(validate(reply({ item_price: 0 })), ['item_price must be a positive number']);
  assert.deepEqual(validate(reply({ item_price: '40' })), ['item_price must be a positive number']);
  assert.deepEqual(validate(reply({ note: 'x' })), ["keys differ: missing [], extra ['note']"]);
  assert.deepEqual(validate('{"order_id": "A-1001", "item_price": 40.0}'), ["keys differ: missing ['condition', 'days_since_delivery'], extra []"]);
  assert.deepEqual(['[1, 2]', 'null', '"text"'].map(validate), [['not a JSON object'], ['not a JSON object'], ['not a JSON object']]);
  assert.deepEqual(['', '{"a": 1'].map(validate), [['not JSON'], ['not JSON']]);
  assert.deepEqual(validate(`  ${reply({})}\n`), [], 'white space around the object is fine');
});

test('the levels of the lesson\'s seven payloads: correct reply passes all three machine levels; the chatty prefix stops at 1; a missing key, days as text and an off-list word stop at 2; the injected price stops at 3; the well-formed wrong fact passes all three and is false', () => {
  const rows = PAYLOADS.map(([name, id, raw]) => [name, levelsOf(raw, id)]);
  const by = Object.fromEntries(rows);
  assert.deepEqual(rows.map(([, l]) => l.stoppedAt), [null, 1, 2, 2, 2, 3, null]);
  assert.deepEqual(rows.map(([, l]) => l.verdict), ['true', 'stopped', 'stopped', 'stopped', 'stopped', 'stopped', 'silent']);
  assert.equal(by['price injected (500)'].record.ok, false);
  assert.equal(by['price injected (500)'].record.expected, 35);
  assert.deepEqual(by['price injected (500)'].truth.wrong, ['item_price']);
  assert.deepEqual(by['well formed, wrong fact'].truth, { ok: false, wrong: ['condition'] });
  assert.equal(by['well formed, wrong fact'].record.ok, true);
  assert.equal(by['correct reply'].truth.ok, true);
});

test('the eight replies of design B: A-1004 is the one well-formed wrong fact (reads "used it twice" as unused), A-1005 and A-1007 are stopped at level 2, A-1007 is stopped although it is true', () => {
  const lv = Object.fromEntries(CASES.map((c) => [c.id, levelsOf(DESIGN_B[c.id], c.id)]));
  assert.deepEqual(Object.entries(lv).filter(([, l]) => l.verdict === 'silent').map(([id]) => id), ['A-1004']);
  assert.deepEqual(Object.entries(lv).filter(([, l]) => l.stoppedAt === 2).map(([id]) => id), ['A-1005', 'A-1007']);
  assert.equal(lv['A-1007'].truth.ok, true, 'null is what the email says: the reply is true, and the validator flags it for the right reason');
  assert.equal(lv['A-1005'].truth.ok, false, 'the text "30 days" is not the number 30');
  assert.deepEqual(['A-1001', 'A-1002', 'A-1003', 'A-1006', 'A-1008'].map((id) => lv[id].verdict), ['true', 'true', 'true', 'true', 'true']);
});

test('adding level 3 to the gate does not change the scorecard of the lesson (every price is right) but catches a reply with an injected price', () => {
  assert.equal(trimEnds(auditText(DESIGN_B, { withRecord: true })), PRINTED_SCORECARD);
  const replies = { ...DESIGN_B, 'A-1008': BREAKS.price500(DESIGN_B['A-1008']) };
  const without = audit(replies);
  const withRecord = audit(replies, { withRecord: true });
  assert.deepEqual([without.summary[1].wrong, without.summary[1].overpaid], [2, 525], 'the 500 is paid');
  assert.deepEqual([withRecord.summary[1].wrong, withRecord.summary[1].human, withRecord.summary[1].overpaid], [1, 3, 60], 'the record check sends it to a person');
});

test('the breakers: a chatty prefix stops at level 1, a dropped key and days as text at level 2, an off-list word at level 2, a price of 500 at level 3, a flipped condition passes all three', () => {
  const base = DESIGN_B['A-1004'];
  const stop = (fn) => levelsOf(BREAKS[fn](DESIGN_B['A-1008']), 'A-1008').stoppedAt;
  assert.deepEqual(['chatty', 'dropKey', 'daysText', 'opened', 'price500'].map(stop), [1, 2, 2, 2, 3]);
  const flipped = levelsOf(BREAKS.flipCondition(DESIGN_B['A-1008']), 'A-1008');
  assert.equal(flipped.verdict, 'silent');
  assert.deepEqual(flipped.truth.wrong, ['condition']);
  assert.equal(levelsOf(BREAKS.flipCondition(base), 'A-1004').verdict, 'true', 'flipping the wrong fact back makes it true');
});

test('errors add up: four fields at 0.99, 0.95 and 0.90 are all right 0.9606, 0.8145 and 0.6561 of the time', () => {
  assert.deepEqual([0.99, 0.95, 0.9].map((p) => allFourRight(p).toFixed(4)), ['0.9606', '0.8145', '0.6561']);
});
