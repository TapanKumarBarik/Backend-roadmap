// The citation gate of lesson 10 (limitations and hallucination), ported from its Python: find citation-shaped strings with a pattern and look each one up in an index of
// "verified authorities". The index is the lesson's made-up toy (two invented cases); the third citation of the lesson's draft is one the court's order in Mata v. Avianca
// lists among the decisions that do not exist. What the gate cannot see is the point of the piece: whether a case that IS in the index says what the sentence claims.

export const VERIFIED = [
  'Example v. Sample Airlines, 100 F.3d 100 (1st Cir. 2001)',
  'Placeholder v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005)'
];

// The lesson's pattern, character for character (Python's re and JavaScript's agree on it for plain ASCII text). Note \dd is a digit followed by the letter d: "F.3d", "F.2d".
const CITATION_SOURCE = String.raw`(?:See |Cf\. |Accord )?([A-Z][\w&']*(?: [A-Z][\w&']*)* v\. [A-Z][\w&',.]*(?: [A-Z][\w&',.]*)*, \d+ F\.\dd \d+ \([^)]*\d{4}\))`;

/** [{ citation, found }]: every citation-shaped string of the text, and whether it is in the index (an exact match of the string). */
export function checkCitations(text, index = VERIFIED) {
  const pattern = new RegExp(CITATION_SOURCE, 'g');
  return [...String(text).matchAll(pattern)].map((m) => ({ citation: m[1], found: index.includes(m[1]) }));
}

export const VERDICTS = { missing: 'send to a person', clean: 'every citation exists in the index' };

/** The lesson's program, as one string: the same lines it prints. */
export function report(text, index = VERIFIED) {
  const results = checkCitations(text, index);
  const missing = results.filter((r) => !r.found);
  return [
    `${results.length} citation-shaped strings found`,
    ...results.map((r) => `  ${r.found ? 'FOUND  ' : 'MISSING'} ${r.citation}`),
    '',
    `verdict: ${missing.length ? VERDICTS.missing : VERDICTS.clean}`,
    'note: FOUND means the string is in the index, not that the case says what the draft says it says.'
  ].join('\n');
}

/** The lesson's draft, exactly as the program has it. */
export const LESSON_DRAFT = 'Courts have held the limitations period runs from the date of the flight. '
  + 'See Example v. Sample Airlines, 100 F.3d 100 (1st Cir. 2001). '
  + 'The same rule applies after a bankruptcy filing, Placeholder v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005), '
  + 'and is tolled by a stay, Varghese v. China Southern Airlines Co., Ltd., 925 F.3d 1339 (11th Cir. 2019).';

// What a claim may cite. `exists` says whether the toy has a case behind the string (so a reader can say what the case contains); `shape` says whether the pattern can read it.
export const CITES = {
  ex: { text: 'Example v. Sample Airlines, 100 F.3d 100 (1st Cir. 2001)', exists: true },
  ph: { text: 'Placeholder v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005)', exists: true },
  va: { text: 'Varghese v. China Southern Airlines Co., Ltd., 925 F.3d 1339 (11th Cir. 2019)', exists: false },
  typo: { text: 'Example v. Sample Airlines, 100 F.3d 101 (1st Cir. 2001)', exists: true },
  shape: { text: 'Example v. Sample Airlines, 100 F. Supp. 2d 100 (S.D.N.Y. 2001)', exists: true },
  none: { text: '', exists: false }
};

// Five sentences of a draft. The first three are the lesson's; the other two are written for this page.
export const CLAIMS = [
  'Courts have held the limitations period runs from the date of the flight.',
  'The same rule applies after a bankruptcy filing.',
  'The period is tolled by a stay.',
  'A claim for lost baggage is governed by the same period.',
  'A late filing is excused if the airline misled the passenger.'
];

/** A row of the draft: { on, cite (a key of CITES), says }; `says` is what a reader who has read the case would find: does the case support the sentence. */
const row = (cite, says = true, on = true) => ({ on, cite, says });
export const PRESETS = {
  lesson: { rows: [row('ex'), row('ph'), row('va', false), row('none', true, false), row('none', true, false)] },
  allGood: { rows: [row('ex'), row('ph'), row('ex'), row('ph'), row('ex')] },
  invented: { rows: [row('ex'), row('ph'), row('va', false), row('ph'), row('ex')] },
  wrongFact: { rows: [row('ex'), row('ph'), row('ex'), row('ph'), row('ex', false)] },
  unreadable: { rows: [row('ex'), row('ph'), row('ex'), row('none', true), row('shape', false)] }
};

/** The sentence with its citation, the way a draft would carry it. */
export function claimText(index, cite) {
  const sentence = CLAIMS[index];
  const c = CITES[cite].text;
  return c ? `${sentence.replace(/\.$/, '')}, ${c}.` : sentence;
}

/**
 * Runs the gate on every claim that is in the draft. Per claim: what the gate saw (`gate`: found, missing or unchecked, because no citation-shaped string was in it)
 * and what the reader says is true (`says`: the case supports the sentence), which the gate never sees. `outcome`:
 *   passed   the citation is in the index and the case supports the sentence
 *   slipped  the citation is in the index and the case does NOT support the sentence: the gate lets it through
 *   blocked  the citation is not in the index: a person looks (a false alarm when the case would have supported it)
 *   unread   no citation the pattern can read: the gate never looked at the claim
 */
export function gateDraft(rows) {
  const claims = [];
  rows.forEach((r, i) => {
    if (!r.on) return;
    const text = claimText(i, r.cite);
    const results = checkCitations(text);
    const gate = results.length === 0 ? 'unchecked' : results.some((x) => !x.found) ? 'missing' : 'found';
    const exists = CITES[r.cite].exists;
    const says = exists && r.says;
    let outcome;
    if (gate === 'unchecked') outcome = 'unread';
    else if (gate === 'missing') outcome = 'blocked';
    else outcome = says ? 'passed' : 'slipped';
    claims.push({ index: i, text, cite: r.cite, results, gate, says, exists, outcome });
  });
  const count = (o) => claims.filter((c) => c.outcome === o).length;
  const missing = claims.filter((c) => c.gate === 'missing').length;
  return {
    claims,
    passed: count('passed'), slipped: count('slipped'), blocked: count('blocked'), unread: count('unread'),
    found: claims.filter((c) => c.gate === 'found').length, missing,
    verdict: missing ? VERDICTS.missing : VERDICTS.clean,
    // claims the gate lets through: it did not block them
    through: claims.filter((c) => c.outcome !== 'blocked').length
  };
}
