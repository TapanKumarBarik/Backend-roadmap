import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive RPO, RTO, and WAL-archiving backup strategy explorer. */
export function mount(body) {
  const state = { mode: 'wal', snapHours: 6, dbGb: 200 };

  const btnSnap = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'snap'; render(); } }, 'Snapshots Only');
  const btnWal = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'wal'; render(); } }, 'Snapshot + Continuous WAL');
  const hVal = h('b');
  const dVal = h('b');
  const hInput = h('input', { type: 'range', min: 1, max: 24, step: 1, value: '6', 'aria-label': 'Snapshot interval hours', onInput: () => { state.snapHours = +hInput.value; render(); } });
  const dInput = h('input', { type: 'range', min: 50, max: 1000, step: 50, value: '200', 'aria-label': 'Database size GB', onInput: () => { state.dbGb = +dInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Strategy'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Backup strategy' }, btnSnap, btnWal)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Snapshot ', hVal), hInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'DB Size ', dVal), dInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 140', class: 'mlfit__svg', role: 'img' });
  const cells = ['Max Data Loss (RPO)', 'Est. Restore (RTO)', 'WAL Replay Gap', 'Tier'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnSnap.setAttribute('aria-pressed', String(state.mode === 'snap'));
    btnWal.setAttribute('aria-pressed', String(state.mode === 'wal'));
    hVal.textContent = `every ${state.snapHours}h`;
    dVal.textContent = `${state.dbGb} GB`;

    const rpo = state.mode === 'wal' ? '≤ 60 sec (PITR)' : `Up to ${state.snapHours}h`;
    const restoreMin = Math.round(state.dbGb / 12 + (state.mode === 'wal' ? state.snapHours * 2.5 : 0));
    cells[0].value.textContent = rpo;
    cells[1].value.textContent = `~${restoreMin} min`;
    cells[2].value.textContent = state.mode === 'wal' ? `≤ ${state.snapHours}h WAL` : 'N/A (Lost)';
    cells[3].value.textContent = state.mode === 'wal' ? 'Production PITR' : 'Dev / Non-Critical';
    status.textContent = state.mode === 'wal'
      ? `Continuous WAL archiving caps RPO at ~1 minute; more frequent snapshots (${state.snapHours}h) cut WAL replay time during RTO.`
      : `Snapshots alone lose up to ${state.snapHours} hours of committed writes on crash.`;

    const wRto = Math.min(340, (restoreMin / 150) * 340);
    svg.replaceChildren(
      s('text', { x: 18, y: 52, 'font-size': '12', fill: 'currentColor' }, 'Est. RTO'),
      s('rect', { x: 100, y: 36, width: Math.max(12, wRto), height: 24, rx: 4, fill: state.mode === 'wal' ? '#10b981' : '#f59e0b' }),
      s('text', { x: 108 + Math.max(12, wRto), y: 52, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, `${restoreMin} min`),
      s('text', { x: 18, y: 104, 'font-size': '12', fill: 'currentColor' }, `RPO: ${rpo} · DB Size: ${state.dbGb} GB`)
    );
  }

  render();
}
