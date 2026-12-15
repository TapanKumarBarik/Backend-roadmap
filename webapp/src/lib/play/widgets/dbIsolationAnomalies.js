import { h } from '../dom.js';

const LEVELS = [
  {
    id: 'ru',
    label: 'Read Uncommitted',
    dirtyRead: 'ALLOWED',
    nonRepeatable: 'ALLOWED',
    phantom: 'ALLOWED',
    writeSkew: 'ALLOWED',
    note: 'Reads uncommitted dirty buffers from other transactions. Almost never used in production.'
  },
  {
    id: 'rc',
    label: 'Read Committed',
    dirtyRead: 'Prevented',
    nonRepeatable: 'ALLOWED',
    phantom: 'ALLOWED',
    writeSkew: 'ALLOWED',
    note: 'PostgreSQL default: each statement gets a fresh snapshot, so two SELECTs in one txn can see different committed rows.'
  },
  {
    id: 'rr',
    label: 'Repeatable Read (SI)',
    dirtyRead: 'Prevented',
    nonRepeatable: 'Prevented',
    phantom: 'Prevented (PG MVCC)',
    writeSkew: 'ALLOWED',
    note: 'Snapshot Isolation: transaction sees a frozen snapshot, preventing phantoms in Postgres, but disjoint writes can still cause Write Skew.'
  },
  {
    id: 'ser',
    label: 'Serializable (SSI)',
    dirtyRead: 'Prevented',
    nonRepeatable: 'Prevented',
    phantom: 'Prevented',
    writeSkew: 'Prevented',
    note: 'Strictest guarantee: tracks SIREAD predicate locks and aborts one txn on serialization cycles (app must retry 40001).'
  }
];

/** Interactive SQL Isolation Level vs. concurrency anomalies explorer. */
export function mount(body) {
  let active = 'rc';

  const btns = LEVELS.map((lvl) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { active = lvl.id; refresh(); } }, lvl.label)
  );

  const matrixEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const noteEl = h('p', { style: 'margin:0;opacity:0.9;font-size:0.92em', 'aria-live': 'polite' });

  function refresh() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(LEVELS[i].id === active)));
    const lvl = LEVELS.find((l) => l.id === active) || LEVELS[1];
    matrixEl.textContent = `Dirty Read: ${lvl.dirtyRead} | Non-Repeatable: ${lvl.nonRepeatable} | Phantom: ${lvl.phantom} | Write Skew: ${lvl.writeSkew}`;
    noteEl.textContent = lvl.note;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Isolation level' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      matrixEl, noteEl
    )
  );
  refresh();
  return null;
}
