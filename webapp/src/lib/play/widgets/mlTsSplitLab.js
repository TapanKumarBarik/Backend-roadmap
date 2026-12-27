import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive time-series CV vs random split and multi-horizon error explorer. */
export function mount(body) {
  const state = { temporal: true, horizon: 4 };

  const btnTemp = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.temporal = true; render(); } }, 'Expanding Window (Clean)');
  const btnRand = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.temporal = false; render(); } }, 'Random K-Fold (Leaky)');
  const hVal = h('b');
  const hInput = h('input', { type: 'range', min: 1, max: 12, step: 1, value: '4', 'aria-label': 'Forecast horizon h', onInput: () => { state.horizon = +hInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Validation Split'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Split strategy' }, btnTemp, btnRand)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Horizon ', hVal), hInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['Reported CV MAE', 'Live Forecast MAE', '90% PI Width', 'Leakage Risk'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnTemp.setAttribute('aria-pressed', String(state.temporal));
    btnRand.setAttribute('aria-pressed', String(!state.temporal));
    hVal.textContent = `h = ${state.horizon}w`;

    const trueMae = 12 + state.horizon * 2.4;
    const cvMae = state.temporal ? trueMae * 0.96 : 8.5 + state.horizon * 0.4;
    const piWidth = 1.645 * 2 * (8 + Math.sqrt(state.horizon) * 6.5);

    cells[0].value.textContent = cvMae.toFixed(1);
    cells[1].value.textContent = trueMae.toFixed(1);
    cells[2].value.textContent = `±${(piWidth / 2).toFixed(1)}`;
    cells[3].value.textContent = state.temporal ? 'None' : 'Future-to-Past';
    status.textContent = state.temporal
      ? `Expanding-window CV (${cvMae.toFixed(1)} MAE) accurately reflects live horizon h=${state.horizon} error (${trueMae.toFixed(1)} MAE).`
      : `Random K-Fold lets future lag/rolling values leak into training, hiding true h=${state.horizon} error (${cvMae.toFixed(1)} vs ${trueMae.toFixed(1)}).`;

    const rows = [
      { label: 'Train', x: 90, w: state.temporal ? 240 : 320, color: '#3b82f6' },
      { label: 'Gap/Embargo', x: state.temporal ? 330 : 90, w: state.temporal ? 25 : 0, color: '#9ca3af' },
      { label: 'Val', x: state.temporal ? 355 : 210, w: 90, color: state.temporal ? '#10b981' : '#ef4444' }
    ];
    svg.replaceChildren(
      s('text', { x: 20, y: 45, 'font-size': '12', fill: 'currentColor' }, state.temporal ? 'Chronological Fold' : 'Random Shuffle (Interleaved)'),
      ...rows.filter((r) => r.w > 0).map((r) => s('rect', { x: r.x, y: 62, width: r.w, height: 28, rx: 4, fill: r.color, 'fill-opacity': '0.85' })),
      s('text', { x: 20, y: 125, 'font-size': '12', fill: 'currentColor' }, `Forecast Error Growth (h = ${state.horizon}): ±${(piWidth / 2).toFixed(1)} units (90% interval)`)
    );
  }

  render();
}
