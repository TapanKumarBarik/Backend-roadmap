import { h } from '../dom.js';

export const SHEET = 'ml';

const STRATEGIES = {
  backup: { label: 'Backup & Restore', rpo: '1–24 hours', rto: '2–8 hours', cost: '1.1×', chaos: 'Manual Failover' },
  pilot: { label: 'Pilot Light', rpo: '1–5 min', rto: '15–45 min', cost: '1.3×', chaos: 'Scale-Up Needed' },
  warm: { label: 'Warm Standby', rpo: '< 1 min', rto: '2–10 min', cost: '1.6×', chaos: 'Auto-Scale Ready' },
  active: { label: 'Active-Active Multi-Region', rpo: '0–5 sec', rto: '< 30 sec', cost: '2.2×', chaos: 'Seamless (DNS/LB)' }
};

/** Interactive Multi-Region DR topology & chaos failover trade-off explorer. */
export function mount(body) {
  const state = { strat: 'warm' };

  const btns = Object.keys(STRATEGIES).map((k) => ({
    k,
    el: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.strat = k; render(); } }, STRATEGIES[k].label)
  }));

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'DR Architecture'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Disaster recovery strategy' }, ...btns.map((b) => b.el)))
  );

  const cells = ['Max Data Loss (RPO)', 'Failover Time (RTO)', 'Infra Cost', 'Region Loss Behavior'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, grid, status);

  function render() {
    for (const b of btns) b.el.setAttribute('aria-pressed', String(b.k === state.strat));
    const s = STRATEGIES[state.strat];
    cells[0].value.textContent = s.rpo;
    cells[1].value.textContent = s.rto;
    cells[2].value.textContent = s.cost;
    cells[3].value.textContent = s.chaos;
    status.textContent = `${s.label}: RPO ${s.rpo}, RTO ${s.rto}, steady-state cost ~${s.cost}. Verify regularly with Game Days and Chaos experiments.`;
  }

  render();
}
