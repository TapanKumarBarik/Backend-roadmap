import { h, s } from '../dom.js';

export const SHEET = 'ml';

const MODELS = {
  ondemand: { label: 'On-Demand', disc: 0, interrupt: 'Never' },
  sp1yr: { label: '1-Yr Savings Plan', disc: 0.30, interrupt: 'Never' },
  ri3yr: { label: '3-Yr Reserved', disc: 0.55, interrupt: 'Never' },
  spot: { label: 'Spot / Preemptible', disc: 0.78, interrupt: '2-min Evict' }
};

/** Interactive Cloud FinOps commitment pricing and utilization waste explorer. */
export function mount(body) {
  const state = { model: 'sp1yr', util: 65 };

  const uVal = h('b');
  const uInput = h('input', { type: 'range', min: 20, max: 100, step: 5, value: '65', 'aria-label': 'Compute utilization percent', onInput: () => { state.util = +uInput.value; render(); } });
  const btns = Object.keys(MODELS).map((k) => ({
    k,
    el: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.model = k; render(); } }, MODELS[k].label)
  }));

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Pricing'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Commitment model' }, ...btns.map((b) => b.el))),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Utilization ', uVal), uInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 140', class: 'mlfit__svg', role: 'img' });
  const cells = ['Monthly Bill (10 VMs)', 'Discount vs OD', 'Idle Waste', 'Eviction Risk'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    uVal.textContent = `${state.util}%`;
    for (const b of btns) b.el.setAttribute('aria-pressed', String(b.k === state.model));

    const m = MODELS[state.model];
    const baseBill = 1400;
    const bill = baseBill * (1 - m.disc);
    const waste = bill * (1 - state.util / 100);

    cells[0].value.textContent = `$${bill.toFixed(0)}/mo`;
    cells[1].value.textContent = `${(m.disc * 100).toFixed(0)}%`;
    cells[2].value.textContent = `$${waste.toFixed(0)}/mo`;
    cells[3].value.textContent = m.interrupt;
    status.textContent = `Rightsize utilization first: at ${state.util}% utilization, $${waste.toFixed(0)}/mo pays for idle CPU even under ${m.label}.`;

    const wUsed = ((bill - waste) / baseBill) * 420;
    const wWaste = (waste / baseBill) * 420;
    svg.replaceChildren(
      s('rect', { x: 36, y: 46, width: Math.max(8, wUsed), height: 30, rx: 4, fill: '#10b981' }),
      s('rect', { x: 36 + Math.max(8, wUsed), y: 46, width: Math.max(0, wWaste), height: 30, rx: 4, fill: '#f59e0b' }),
      s('text', { x: 36, y: 108, 'font-size': '12', fill: 'currentColor' }, `Green = Utilized ($${(bill - waste).toFixed(0)}) · Amber = Idle Waste ($${waste.toFixed(0)})`)
    );
  }

  render();
}
