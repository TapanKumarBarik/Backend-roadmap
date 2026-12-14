import { h } from '../dom.js';

const BASE_ROWS = [105, 104, 103, 102, 101, 100];

/** Interactive Offset vs Cursor pagination stability demo under concurrent inserts. */
export function mount(body) {
  let inserted = false;
  let mode = 'offset';

  const offBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = 'offset'; refresh(); } }, 'Offset (OFFSET 3)');
  const curBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = 'cursor'; refresh(); } }, 'Cursor (id < 103)');
  const insBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { inserted = !inserted; refresh(); } });

  const page1El = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const page2El = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const noteEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    offBtn.setAttribute('aria-pressed', String(mode === 'offset'));
    curBtn.setAttribute('aria-pressed', String(mode === 'cursor'));
    insBtn.textContent = inserted ? 'Reset (Undo Insert #106)' : 'Insert New Row (#106) Before Page 2';
    insBtn.setAttribute('aria-pressed', String(inserted));

    const p1 = BASE_ROWS.slice(0, 3);
    const live = inserted ? [106, ...BASE_ROWS] : BASE_ROWS;
    const p2 = mode === 'offset' ? live.slice(3, 6) : live.filter((id) => id < 103).slice(0, 3);

    page1El.textContent = `Page 1 (LIMIT 3): [${p1.join(', ')}]`;
    page2El.textContent = `Page 2 (${mode === 'offset' ? 'OFFSET 3' : 'WHERE id < 103'}): [${p2.join(', ')}]`;
    if (inserted && mode === 'offset') {
      noteEl.textContent = 'BUG: Row #103 shifted to index 3 and appeared TWICE across Page 1 and Page 2!';
    } else if (inserted) {
      noteEl.textContent = 'STABLE: Cursor anchored at id < 103—Page 2 still returns [102, 101, 100] with zero duplicates.';
    } else {
      noteEl.textContent = 'Without concurrent writes both look identical. Click "Insert New Row (#106)" to see the drift.';
    }
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Pagination strategy' }, offBtn, curBtn),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Concurrent write' }, insBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      page1El, page2El, noteEl
    )
  );
  refresh();
  return null;
}
