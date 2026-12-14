import { h } from '../dom.js';

const AUTHORS = [
  { name: 'Ada', email: 'ada@example.org' },
  { name: 'Grace', email: 'grace@corp.io' },
  { name: 'Alan', email: null }
];

/** Interactive SPARQL OPTIONAL + FILTER scope trap. */
export function mount(body) {
  let scope = 'outside';

  const outBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { scope = 'outside'; refresh(); } }, 'FILTER Outside OPTIONAL (Trap)');
  const inBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { scope = 'inside'; refresh(); } }, 'FILTER Inside OPTIONAL (Fix)');

  const queryEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.88em' });
  const rowsEl = h('p', { style: 'margin:0 0 4px;font-weight:700;font-family:var(--font-mono,monospace)' });
  const noteEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    outBtn.setAttribute('aria-pressed', String(scope === 'outside'));
    inBtn.setAttribute('aria-pressed', String(scope === 'inside'));

    if (scope === 'outside') {
      queryEl.textContent = 'WHERE { ?a a :Author . OPTIONAL { ?a :email ?e } FILTER(CONTAINS(?e, "@example.org")) }';
      const rows = AUTHORS.filter((a) => a.email && a.email.includes('@example.org'));
      rowsEl.textContent = `Returned (${rows.length}): ` + rows.map((a) => `${a.name} (${a.email})`).join(', ');
      noteEl.textContent = 'TRAP: Alan (no email) and Grace are BOTH dropped! Putting FILTER outside OPTIONAL turns OPTIONAL into a strict inner join.';
    } else {
      queryEl.textContent = 'WHERE { ?a a :Author . OPTIONAL { ?a :email ?e . FILTER(CONTAINS(?e, "@example.org")) } }';
      const rows = AUTHORS.map((a) => ({
        name: a.name,
        email: a.email && a.email.includes('@example.org') ? a.email : 'UNBOUND'
      }));
      rowsEl.textContent = `Returned (${rows.length}): ` + rows.map((a) => `${a.name} (${a.email})`).join(', ');
      noteEl.textContent = 'FIXED: All 3 authors remain! Only non-matching emails become UNBOUND.';
    }
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Filter placement' }, outBtn, inBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      queryEl, rowsEl, noteEl
    )
  );
  refresh();
  return null;
}
