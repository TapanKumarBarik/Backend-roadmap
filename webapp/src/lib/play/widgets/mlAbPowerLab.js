import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive A/B test sample size, power, and peeking false-positive simulator. */
export function mount(body) {
  const state = { p0: 0.10, mde: 0.02, peeking: false };

  const p0Val = h('b');
  const mdeVal = h('b');
  const p0Input = h('input', { type: 'range', min: 0.04, max: 0.30, step: 0.02, value: '0.10', 'aria-label': 'Baseline conversion rate', onInput: () => { state.p0 = +p0Input.value; render(); } });
  const mdeInput = h('input', { type: 'range', min: 0.01, max: 0.06, step: 0.005, value: '0.02', 'aria-label': 'Minimum detectable effect', onInput: () => { state.mde = +mdeInput.value; render(); } });

  const btnFixed = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.peeking = false; render(); } }, 'Fixed Horizon');
  const btnPeek = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.peeking = true; render(); } }, '5 Uncorrected Peeks');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Baseline ', p0Val), p0Input)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'MDE ', mdeVal), mdeInput)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Stopping'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Stopping rule' }, btnFixed, btnPeek))
  );

  const svg = s('svg', { viewBox: '0 0 520 155', class: 'mlfit__svg', role: 'img' });
  const cells = ['n / Arm (80% Power)', 'Total Sample', 'Nominal α', 'Effective False+'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    p0Val.textContent = `${(state.p0 * 100).toFixed(0)}%`;
    mdeVal.textContent = `+${(state.mde * 100).toFixed(1)}pp`;
    btnFixed.setAttribute('aria-pressed', String(!state.peeking));
    btnPeek.setAttribute('aria-pressed', String(state.peeking));

    const p1 = state.p0 + state.mde;
    const pBar = (state.p0 + p1) / 2;
    const zAlpha = 1.96;
    const zBeta = 0.84;
    const nArm = Math.ceil(((zAlpha * Math.sqrt(2 * pBar * (1 - pBar)) + zBeta * Math.sqrt(state.p0 * (1 - state.p0) + p1 * (1 - p1))) ** 2) / (state.mde ** 2));
    const effAlpha = state.peeking ? 0.142 : 0.05;

    cells[0].value.textContent = nArm.toLocaleString();
    cells[1].value.textContent = (2 * nArm).toLocaleString();
    cells[2].value.textContent = '5.0%';
    cells[3].value.textContent = `${(effAlpha * 100).toFixed(1)}%`;
    status.textContent = state.peeking
      ? `Peeking 5 times without alpha-spending inflates Type I false positives from 5.0% to ~14.2%.`
      : `Fixed-horizon test requires ${nArm.toLocaleString()} users per arm (${(2 * nArm).toLocaleString()} total) for 80% power at α=0.05.`;

    const wNom = 110;
    const wEff = (effAlpha / 0.15) * 320;
    svg.replaceChildren(
      s('text', { x: 18, y: 48, 'font-size': '12', fill: 'currentColor' }, 'Nominal α = 5%'),
      s('rect', { x: 150, y: 32, width: wNom, height: 22, rx: 4, fill: '#3b82f6' }),
      s('text', { x: 18, y: 102, 'font-size': '12', fill: 'currentColor' }, 'Effective False+'),
      s('rect', { x: 150, y: 86, width: wEff, height: 22, rx: 4, fill: state.peeking ? '#ef4444' : '#10b981' }),
      s('text', { x: 158 + wEff, y: 102, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, `${(effAlpha * 100).toFixed(1)}%`)
    );
  }

  render();
}
