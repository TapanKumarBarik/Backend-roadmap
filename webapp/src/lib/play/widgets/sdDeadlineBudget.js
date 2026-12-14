import { h } from '../dom.js';

const BUDGETS = [200, 300, 500];
const HOP2_LAT = [80, 180, 260];

/** Interactive Deadline Propagation across microservices (Gateway -> Orders -> Inventory -> DB). */
export function mount(body) {
  let totalBudget = 300;
  let hop2Ms = 180;

  const budBtns = BUDGETS.map((b) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { totalBudget = b; refresh(); } }, `Budget ${b} ms`)
  );
  const hopBtns = HOP2_LAT.map((l) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { hop2Ms = l; refresh(); } }, `Orders took ${l} ms`)
  );

  const traceEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.88em' });
  const resEl = h('p', { style: 'margin:0;font-weight:700', 'aria-live': 'polite' });

  function refresh() {
    budBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(BUDGETS[i] === totalBudget)));
    hopBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(HOP2_LAT[i] === hop2Ms)));

    const hop1 = 50;
    const remAfter1 = totalBudget - hop1;
    const remAfter2 = remAfter1 - hop2Ms;

    traceEl.textContent = `Gateway (${totalBudget}ms) -> Auth (${hop1}ms, rem ${remAfter1}ms) -> Orders (${hop2Ms}ms, rem ${remAfter2}ms) -> DB`;
    if (remAfter2 <= 0) {
      resEl.textContent = `DEADLINE EXCEEDED (rem ${remAfter2} ms): Orders cancels ctx before calling DB—zero zombie DB work!`;
    } else {
      resEl.textContent = `OK: Inventory/DB receives remaining deadline = ${remAfter2} ms.`;
    }
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Gateway deadline' }, ...budBtns),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Orders latency' }, ...hopBtns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      traceEl, resEl
    )
  );
  refresh();
  return null;
}
