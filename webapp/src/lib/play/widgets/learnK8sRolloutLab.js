import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Kubernetes RollingUpdate & HPA replica calculator. */
export function mount(body) {
  const state = { replicas: 4, maxSurge: 1, maxUnavail: 0, cpuPct: 110 };

  const mkSlider = (label, min, max, step, key) => {
    const val = h('b');
    const input = h('input', {
      type: 'range', min, max, step, value: String(state[key]),
      'aria-label': label,
      onInput: () => { state[key] = +input.value; render(); }
    });
    return { wrap: h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, `${label} `, val), input)), val };
  };

  const sRep = mkSlider('Replicas', 2, 8, 1, 'replicas');
  const sSurge = mkSlider('maxSurge', 0, 2, 1, 'maxSurge');
  const sUnav = mkSlider('maxUnavailable', 0, 2, 1, 'maxUnavail');
  const sCpu = mkSlider('Avg CPU % (Target 60%)', 30, 180, 10, 'cpuPct');

  const controls = h('div', { class: 'lec-controls' }, sRep.wrap, sSurge.wrap, sUnav.wrap, sCpu.wrap);
  const svg = s('svg', { viewBox: '0 0 520 155', class: 'mlfit__svg', role: 'img' });
  const cells = ['Max Total Pods', 'Min Ready Pods', 'HPA Desired', 'Rollout Safety'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    sRep.val.textContent = String(state.replicas);
    sSurge.val.textContent = String(state.maxSurge);
    sUnav.val.textContent = String(state.maxUnavail);
    sCpu.val.textContent = `${state.cpuPct}%`;

    const invalid = state.maxSurge === 0 && state.maxUnavail === 0;
    const maxPods = state.replicas + state.maxSurge;
    const minReady = Math.max(0, state.replicas - state.maxUnavail);
    const hpaDesired = Math.max(1, Math.ceil(state.replicas * (state.cpuPct / 60)));

    cells[0].value.textContent = invalid ? 'Deadlock' : String(maxPods);
    cells[1].value.textContent = String(minReady);
    cells[2].value.textContent = `${hpaDesired} pods`;
    cells[3].value.textContent = invalid ? 'Invalid (0/0)' : minReady === state.replicas ? 'Zero-Downtime' : 'Reduced Capacity';
    status.textContent = invalid
      ? 'maxSurge=0 and maxUnavailable=0 cannot both be zero; Kubernetes rejects the Deployment.'
      : `During rollout: up to ${maxPods} pods exist, at least ${minReady} stay Ready. HPA scales ${state.replicas} -> ${hpaDesired} pods at ${state.cpuPct}% CPU.`;

    svg.replaceChildren(
      ...Array.from({ length: maxPods }, (_, i) => {
        const isReady = i < minReady;
        return s('rect', {
          x: 24 + i * 48, y: 42, width: 38, height: 38, rx: 6,
          fill: isReady ? '#10b981' : '#f59e0b',
          'fill-opacity': '0.85'
        });
      }),
      s('text', { x: 24, y: 112, 'font-size': '12', fill: 'currentColor' }, `Green = minReady (${minReady}) · Amber = surge/updating (${maxPods - minReady}) · HPA target = ${hpaDesired}`)
    );
  }

  render();
}
