import { h } from '../dom.js';

const PAYLOADS = [
  {
    label: 'Valid Author',
    data: ':ada a :Author ; :name "Ada Lovelace" ; :orcid "0000-0001-2345-6789" .',
    conforms: true,
    report: 'sh:conforms true — 0 violations. All SHACL cardinality, datatype, and regex shapes pass.'
  },
  {
    label: 'Missing :name',
    data: ':ada a :Author ; :orcid "0000-0001-2345-6789" .',
    conforms: false,
    report: 'sh:conforms false — Violation on :ada -> :name: sh:MinCountConstraintComponent (expected >= 1, got 0).'
  },
  {
    label: 'Bad ORCID Format',
    data: ':ada a :Author ; :name "Ada" ; :orcid "12345" .',
    conforms: false,
    report: 'sh:conforms false — Violation on :ada -> :orcid: sh:PatternConstraintComponent ("12345" fails ^\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]$).'
  }
];

/** Interactive SHACL NodeShape validation tester. */
export function mount(body) {
  let idx = 0;

  const btns = PAYLOADS.map((p, i) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { idx = i; refresh(); } }, p.label)
  );

  const shapeEl = h('p', { style: 'margin:0 0 6px;font-size:0.88em;opacity:0.85' });
  const dataEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.88em' });
  const resEl = h('p', { style: 'margin:0;font-weight:700', 'aria-live': 'polite' });

  function refresh() {
    const p = PAYLOADS[idx];
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)));
    shapeEl.textContent = 'Shape: :AuthorShape -> :name (minCount 1, xsd:string), :orcid (pattern 0000-0000-0000-0000)';
    dataEl.textContent = `Data: ${p.data}`;
    resEl.textContent = p.report;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'RDF payload' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      shapeEl, dataEl, resEl
    )
  );
  refresh();
  return null;
}
