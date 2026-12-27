import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive feature leakage and scaling comparator: leaky global fit vs clean pipeline fit. */
export function mount(body) {
  const state = { leaky: true, rarity: 5 };

  const btnLeaky = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.leaky = true; render(); } }, 'Fit on Full Data (Leaky)');
  const btnClean = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.leaky = false; render(); } }, 'Fit Inside CV Fold (Clean)');
  const rarityVal = h('b');
  const rarityInput = h('input', {
    type: 'range', min: 1, max: 10, step: 1, value: String(state.rarity),
    'aria-label': 'Target encoding rarity smoothing',
    onInput: () => { state.rarity = +rarityInput.value; render(); }
  });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Pipeline'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Pipeline mode' }, btnLeaky, btnClean)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Rare-Category Count ', rarityVal), rarityInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 170', class: 'mlfit__svg', role: 'img' });
  const cells = ['Offline CV AUC', 'Production AUC', 'Optimism Gap', 'Verdict'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnLeaky.setAttribute('aria-pressed', String(state.leaky));
    btnClean.setAttribute('aria-pressed', String(!state.leaky));
    rarityVal.textContent = `n = ${state.rarity}`;

    const rareBoost = (11 - state.rarity) * 0.012;
    const cvAuc = state.leaky ? Math.min(0.97, 0.84 + rareBoost) : 0.835;
    const prodAuc = state.leaky ? Math.max(0.68, 0.78 - rareBoost * 0.8) : 0.831;
    const gap = cvAuc - prodAuc;

    cells[0].value.textContent = cvAuc.toFixed(3);
    cells[1].value.textContent = prodAuc.toFixed(3);
    cells[2].value.textContent = `${gap >= 0 ? '+' : ''}${gap.toFixed(3)}`;
    cells[3].value.textContent = state.leaky ? 'Skewed / Overfit' : 'Calibrated';
    status.textContent = state.leaky
      ? `Target/scaler stats leaked from validation rows: offline CV looks like ${cvAuc.toFixed(3)} but production drops to ${prodAuc.toFixed(3)}.`
      : `Out-of-fold / Pipeline fit prevents leakage: CV (${cvAuc.toFixed(3)}) closely matches production (${prodAuc.toFixed(3)}).`;

    const barW = (auc) => Math.max(20, ((auc - 0.5) / 0.5) * 340);
    svg.replaceChildren(
      s('text', { x: 18, y: 52, 'font-size': '12', fill: 'currentColor' }, 'Offline CV AUC'),
      s('rect', { x: 130, y: 36, width: barW(cvAuc), height: 24, rx: 4, fill: state.leaky ? '#f59e0b' : '#10b981' }),
      s('text', { x: 138 + barW(cvAuc), y: 53, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, cvAuc.toFixed(3)),
      s('text', { x: 18, y: 112, 'font-size': '12', fill: 'currentColor' }, 'Production AUC'),
      s('rect', { x: 130, y: 96, width: barW(prodAuc), height: 24, rx: 4, fill: state.leaky ? '#ef4444' : '#3b82f6' }),
      s('text', { x: 138 + barW(prodAuc), y: 113, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, prodAuc.toFixed(3))
    );
  }

  render();
}
