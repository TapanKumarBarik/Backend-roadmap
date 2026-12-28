import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive SLO error budget & burn-rate alerting explorer (99.9% 30-day SLO). */
export function mount(body) {
  const state = { errPct: 0.5 };

  const eVal = h('b');
  const eInput = h('input', { type: 'range', min: 0.05, max: 3.0, step: 0.05, value: '0.5', 'aria-label': 'Current error rate percent', onInput: () => { state.errPct = +eInput.value; render(); } });
  const controls = h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Current Error Rate (SLO 0.10%) ', eVal), eInput));

  const svg = s('svg', { viewBox: '0 0 520 145', class: 'mlfit__svg', role: 'img' });
  const cells = ['Burn Rate', 'Budget Exhausted In', '30d Budget (99.9%)', 'Alert Action'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    eVal.textContent = `${state.errPct.toFixed(2)}%`;

    const sloBudget = 0.10;
    const burn = state.errPct / sloBudget;
    const daysLeft = 30 / burn;
    const action = burn >= 14.4 ? 'PAGE (2% in 1h)' : burn >= 6 ? 'TICKET / WARN' : 'OK (Monitor)';

    cells[0].value.textContent = `${burn.toFixed(1)}×`;
    cells[1].value.textContent = daysLeft < 1 ? `${(daysLeft * 24).toFixed(1)} hours` : `${daysLeft.toFixed(1)} days`;
    cells[2].value.textContent = '43.2 min/mo';
    cells[3].value.textContent = action;
    status.textContent = `At ${state.errPct.toFixed(2)}% error rate against a 99.9% SLO (0.10% budget), burn rate is ${burn.toFixed(1)}× — exhausting the 30-day budget in ${cells[1].value.textContent}.`;

    const wB = Math.min(340, (burn / 30) * 340);
    svg.replaceChildren(
      s('text', { x: 18, y: 55, 'font-size': '12', fill: 'currentColor' }, 'Burn Rate'),
      s('rect', { x: 105, y: 39, width: Math.max(6, wB), height: 24, rx: 4, fill: burn >= 14.4 ? '#ef4444' : burn >= 6 ? '#f59e0b' : '#10b981' }),
      s('text', { x: 113 + Math.max(6, wB), y: 55, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, `${burn.toFixed(1)}×`)
    );
  }

  render();
}
