import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive seat/inventory concurrency & locking strategy explorer. */
export function mount(body) {
  const state = { lock: 'optimistic' };

  const btnNone = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.lock = 'none'; render(); } }, 'Unprotected Check-Then-Act');
  const btnOpt = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.lock = 'optimistic'; render(); } }, 'Optimistic CAS (Version)');
  const btnPess = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.lock = 'pessimistic'; render(); } }, 'Pessimistic Lock / TTL Hold');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Concurrency Control'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Concurrency strategy' }, btnNone, btnOpt, btnPess))
  );

  const svg = s('svg', { viewBox: '0 0 520 135', class: 'mlfit__svg', role: 'img' });
  const cells = ['User A Result', 'User B Result', 'Double-Booked?', 'Contention Cost'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnNone.setAttribute('aria-pressed', String(state.lock === 'none'));
    btnOpt.setAttribute('aria-pressed', String(state.lock === 'optimistic'));
    btnPess.setAttribute('aria-pressed', String(state.lock === 'pessimistic'));

    if (state.lock === 'none') {
      cells[0].value.textContent = 'Booked Seat 4A';
      cells[1].value.textContent = 'Booked Seat 4A';
      cells[2].value.textContent = 'YES (Race Bug!)';
      cells[3].value.textContent = 'None (Broken)';
      status.textContent = 'Both threads read status=AVAILABLE before either commits — silent double-booking.';
    } else if (state.lock === 'optimistic') {
      cells[0].value.textContent = 'Booked (v1 -> v2)';
      cells[1].value.textContent = '409 Conflict (0 rows)';
      cells[2].value.textContent = 'No (Safe)';
      cells[3].value.textContent = 'Low (No Lock Wait)';
      status.textContent = 'UPDATE ... WHERE version = 1 succeeds for one buyer and rejects the second cleanly.';
    } else {
      cells[0].value.textContent = 'Holds Lock -> Books';
      cells[1].value.textContent = 'Waits / Sees Held';
      cells[2].value.textContent = 'No (Safe)';
      cells[3].value.textContent = 'Moderate (Needs TTL)';
      status.textContent = 'Row lock or Redis TTL hold serializes access; always attach a TTL so abandoned carts expire.';
    }

    const color = state.lock === 'none' ? '#ef4444' : '#10b981';
    svg.replaceChildren(
      s('rect', { x: 24, y: 26, width: 220, height: 32, rx: 4, fill: '#3b82f6', 'fill-opacity': '0.2', stroke: '#3b82f6' }),
      s('text', { x: 134, y: 47, 'text-anchor': 'middle', 'font-size': '12', fill: 'currentColor' }, 'Thread A: Book(Seat 4A)'),
      s('rect', { x: 24, y: 74, width: 220, height: 32, rx: 4, fill: '#f59e0b', 'fill-opacity': '0.2', stroke: '#f59e0b' }),
      s('text', { x: 134, y: 95, 'text-anchor': 'middle', 'font-size': '12', fill: 'currentColor' }, 'Thread B: Book(Seat 4A)'),
      s('rect', { x: 280, y: 46, width: 215, height: 42, rx: 6, fill: color, 'fill-opacity': '0.2', stroke: color }),
      s('text', { x: 387, y: 72, 'text-anchor': 'middle', 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, state.lock === 'none' ? 'Invariant Broken (2 Owners)' : 'Invariant Preserved (1 Owner)')
    );
  }

  render();
}
