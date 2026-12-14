import { h } from '../dom.js';

const SCENARIOS = [
  {
    label: 'Missing email on Person',
    fact: 'Graph has: (:Person {name: "Alice"}) — no email property.',
    rule: 'Rule: Every Person must have >= 1 email (minCount 1).',
    cwa: 'CWA (SQL / SHACL): VIOLATION — email is missing, so data is invalid!',
    owa: 'OWA (OWL Reasoner): VALID / UNKNOWN — Alice probably has an email we just have not recorded yet.'
  },
  {
    label: 'Two distinct IRIs',
    fact: 'Graph has: ex:PaperA and ex:PaperB with no owl:differentFrom axiom.',
    rule: 'Rule: Author can have at most 1 paper (maxCardinality 1).',
    cwa: 'CWA (SQL / SHACL): VIOLATION — count = 2 > 1!',
    owa: 'OWA (OWL Reasoner): CONSISTENT — infers ex:PaperA owl:sameAs ex:PaperB (No Unique Name Assumption)!'
  }
];

/** Interactive Open-World (OWA) vs Closed-World (CWA) reasoning comparator. */
export function mount(body) {
  let idx = 0;

  const btns = SCENARIOS.map((s, i) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { idx = i; refresh(); } }, s.label)
  );

  const factEl = h('p', { style: 'margin:0 0 4px;font-family:var(--font-mono,monospace);font-size:0.9em' });
  const ruleEl = h('p', { style: 'margin:0 0 8px;font-size:0.92em;opacity:0.85' });
  const cwaEl = h('p', { style: 'margin:0 0 4px;font-weight:600' });
  const owaEl = h('p', { style: 'margin:0;font-weight:600', 'aria-live': 'polite' });

  function refresh() {
    const s = SCENARIOS[idx];
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)));
    factEl.textContent = s.fact;
    ruleEl.textContent = s.rule;
    cwaEl.textContent = s.cwa;
    owaEl.textContent = s.owa;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Scenario' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      factEl, ruleEl, cwaEl, owaEl
    )
  );
  refresh();
  return null;
}
