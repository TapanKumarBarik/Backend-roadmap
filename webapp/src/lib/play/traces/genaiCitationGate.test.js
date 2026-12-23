import test from 'node:test';
import assert from 'node:assert/strict';
import { CITES, CLAIMS, LESSON_DRAFT, PRESETS, VERIFIED, checkCitations, claimText, gateDraft, report } from './genaiCitationGate.js';

// The expected values come from running the lesson's own Python (citation_check.py: the same pattern, the same index) on the same strings.

test("the lesson's draft: 3 citation-shaped strings, two FOUND and the Varghese one MISSING, verdict 'send to a person' (the output printed in lesson 10)", () => {
  assert.equal(report(LESSON_DRAFT), [
    '3 citation-shaped strings found',
    '  FOUND   Example v. Sample Airlines, 100 F.3d 100 (1st Cir. 2001)',
    '  FOUND   Placeholder v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005)',
    '  MISSING Varghese v. China Southern Airlines Co., Ltd., 925 F.3d 1339 (11th Cir. 2019)',
    '',
    'verdict: send to a person',
    'note: FOUND means the string is in the index, not that the case says what the draft says it says.'
  ].join('\n'));
});

test('the index is the two invented cases, and an exact string is all it matches (one digit changed is MISSING)', () => {
  assert.equal(VERIFIED.length, 2);
  assert.deepEqual(checkCitations('See Example v. Sample Airlines, 100 F.3d 101 (1st Cir. 2001).'), [{ citation: 'Example v. Sample Airlines, 100 F.3d 101 (1st Cir. 2001)', found: false }]);
});

test('what the pattern does with other texts is what Python says: See, Cf. and Accord are not part of the match; a text with no citation, a lower-case one, or an F. Supp. one gives nothing', () => {
  assert.deepEqual(checkCitations('Accord Placeholder v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005). Cf. Example v. Sample Airlines, 100 F.3d 100 (1st Cir. 2001).').map((r) => r.found), [true, true]);
  assert.deepEqual(checkCitations('The period runs from the date of the flight.'), []);
  assert.deepEqual(checkCitations('Varghese v. China Southern Airlines, 925 F. Supp. 2d 1339 (S.D.N.Y. 2019).'), []);
  assert.deepEqual(checkCitations('see example v. sample airlines, 100 F.3d 100 (1st Cir. 2001).'), []);
  // an ampersand cannot start a word in the pattern, so the match starts after it and the string is not the one in the index
  assert.deepEqual(checkCitations('Smith & Sons v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005).'), [{ citation: 'Sons v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005)', found: false }]);
});

test('every claim and citation pairing is read as Python reads it: found, missing, or not looked at (no citation-shaped string)', () => {
  const expected = { ex: 'found', ph: 'found', va: 'missing', typo: 'missing', shape: 'unchecked', none: 'unchecked' };
  CLAIMS.forEach((_, i) => {
    for (const [key, gate] of Object.entries(expected)) {
      const rows = CLAIMS.map(() => ({ on: false, cite: 'none', says: true }));
      rows[i] = { on: true, cite: key, says: true };
      assert.equal(gateDraft(rows).claims[0].gate, gate, `claim ${i} with ${key}`);
    }
  });
  assert.equal(claimText(2, 'va'), 'The period is tolled by a stay, Varghese v. China Southern Airlines Co., Ltd., 925 F.3d 1339 (11th Cir. 2019).');
});

test("preset 'the lesson's draft': three claims, two FOUND, one MISSING, so the draft goes to a person", () => {
  const r = gateDraft(PRESETS.lesson.rows);
  assert.equal(r.claims.length, 3);
  assert.deepEqual(r.claims.map((c) => c.gate), ['found', 'found', 'missing']);
  assert.deepEqual([r.found, r.missing, r.unread, r.verdict], [2, 1, 0, 'send to a person']);
  assert.deepEqual(r.claims.map((c) => c.outcome), ['passed', 'passed', 'blocked']);
});

test('(a) all supported: five claims, every citation in the index, the verdict is clean and nothing slipped through', () => {
  const r = gateDraft(PRESETS.allGood.rows);
  assert.deepEqual([r.claims.length, r.found, r.missing, r.passed, r.slipped, r.blocked, r.unread, r.verdict], [5, 5, 0, 5, 0, 0, 0, 'every citation exists in the index']);
});

test('(b) one invented citation: the Varghese one is MISSING, the draft is sent to a person, the other four pass', () => {
  const r = gateDraft(PRESETS.invented.rows);
  assert.deepEqual([r.found, r.missing, r.passed, r.blocked, r.slipped, r.verdict], [4, 1, 4, 1, 0, 'send to a person']);
  assert.equal(r.claims[2].exists, false, 'no case stands behind it, so it cannot support anything');
  assert.equal(r.claims[2].says, false);
});

test('(c) supported in words and wrong in fact: the citation is in the index, the case does not say it, and the gate still says every citation exists', () => {
  const r = gateDraft(PRESETS.wrongFact.rows);
  assert.deepEqual([r.found, r.missing, r.passed, r.slipped, r.blocked, r.verdict], [5, 0, 4, 1, 0, 'every citation exists in the index']);
  assert.equal(r.claims[4].outcome, 'slipped');
  assert.equal(r.through, 5, 'the gate lets all five through');
});

test('no citation or one the pattern cannot read: the gate never looks at the claim, and the verdict can still be clean', () => {
  const r = gateDraft(PRESETS.unreadable.rows);
  assert.deepEqual([r.found, r.missing, r.unread, r.verdict], [3, 0, 2, 'every citation exists in the index']);
  assert.deepEqual(r.claims.slice(3).map((c) => c.outcome), ['unread', 'unread']);
});

test('a mistyped citation of a case that does say the sentence is blocked: a false alarm a person clears', () => {
  const rows = CLAIMS.map(() => ({ on: false, cite: 'none', says: true }));
  rows[0] = { on: true, cite: 'typo', says: true };
  const r = gateDraft(rows);
  assert.equal(r.claims[0].outcome, 'blocked');
  assert.equal(r.claims[0].says, true);
});

test('the toy has one invented case and four that exist', () => {
  assert.deepEqual(Object.entries(CITES).filter(([, c]) => c.text && !c.exists).map(([k]) => k), ['va']);
});
