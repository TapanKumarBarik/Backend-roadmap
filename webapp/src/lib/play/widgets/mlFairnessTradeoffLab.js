import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Fairness Impossibility & Group Threshold Trade-off Explorer. */
export function mount(body) {
  const state = { threshB: 0.50 };

  const tVal = h('b');
  const tInput = h('input', {
    type: 'range', min: 0.25, max: 0.75, step: 0.05, value: '0.50',
    'aria-label': 'Group B decision threshold',
    onInput: () => { state.threshB = +tInput.value; render(); }
  });
  const controls = h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Group B Threshold (Group A fixed at 0.50) ', tVal), tInput));

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['Dem. Parity Δ', 'Equal Opp (TPR Δ)', 'Precision Gap', 'Status'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    tVal.textContent = `t_B = ${state.threshB.toFixed(2)}`;

    // Group A (base rate 0.40) at fixed t_A = 0.50
    const dpA = 0.42;
    const tprA = 0.78;
    const precA = 0.74;

    // Group B (base rate 0.20) varies with t_B
    const dpB = Math.max(0.08, Math.min(0.65, 0.26 + (0.50 - state.threshB) * 0.75));
    const tprB = Math.max(0.35, Math.min(0.95, 0.68 + (0.50 - state.threshB) * 0.85));
    const precB = Math.max(0.35, Math.min(0.90, 0.58 + (state.threshB - 0.50) * 0.85));

    const dpGap = Math.abs(dpA - dpB);
    const tprGap = Math.abs(tprA - tprB);
    const precGap = Math.abs(precA - precB);

    cells[0].value.textContent = `${(dpGap * 100).toFixed(1)}pp`;
    cells[1].value.textContent = `${(tprGap * 100).toFixed(1)}pp`;
    cells[2].value.textContent = `${(precGap * 100).toFixed(1)}pp`;
    cells[3].value.textContent = (dpGap < 0.05 && precGap < 0.05) ? 'Satisfied' : 'Impossibility Trade-off';
    status.textContent = `Lowering t_B closes Demographic Parity (${(dpGap * 100).toFixed(1)}pp gap) but widens Precision gap (${(precGap * 100).toFixed(1)}pp) due to unequal base rates (40% vs 20%).`;

    const bars = [
      { label: 'Selection Rate (DP)', a: dpA, b: dpB, y: 36 },
      { label: 'True Positive Rate', a: tprA, b: tprB, y: 86 },
      { label: 'Precision (PPV)', a: precA, b: precB, y: 136 }
    ];
    svg.replaceChildren(
      ...bars.map((row) => s('g', {},
        s('text', { x: 16, y: row.y + 10, 'font-size': '11', fill: 'currentColor' }, row.label),
        s('rect', { x: 155, y: row.y - 6, width: row.a * 300, height: 11, rx: 2, fill: '#3b82f6' }),
        s('rect', { x: 155, y: row.y + 8, width: row.b * 300, height: 11, rx: 2, fill: '#f59e0b' }),
        s('text', { x: 162 + Math.max(row.a, row.b) * 300, y: row.y + 10, 'font-size': '11', fill: 'currentColor' }, `${(row.a * 100).toFixed(0)}% vs ${(row.b * 100).toFixed(0)}%`)
      )),
      s('text', { x: 155, y: 16, 'font-size': '11', fill: '#3b82f6' }, '■ Group A (t=0.50)'),
      s('text', { x: 295, y: 16, 'font-size': '11', fill: '#f59e0b' }, `■ Group B (t=${state.threshB.toFixed(2)})`)
    );
  }

  render();
}
