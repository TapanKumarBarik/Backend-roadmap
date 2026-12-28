import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive serverless container (ACA minReplicas=0) vs AKS always-on scaling explorer. */
export function mount(body) {
  const state = { rps: 120, scaleZero: true };

  const rVal = h('b');
  const rInput = h('input', { type: 'range', min: 0, max: 500, step: 20, value: '120', 'aria-label': 'Incoming RPS', onInput: () => { state.rps = +rInput.value; render(); } });
  const btnZero = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.scaleZero = true; render(); } }, 'minReplicas = 0');
  const btnOne = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.scaleZero = false; render(); } }, 'minReplicas = 1');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Traffic ', rVal), rInput)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Idle Policy'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Idle replica policy' }, btnZero, btnOne))
  );

  const svg = s('svg', { viewBox: '0 0 520 145', class: 'mlfit__svg', role: 'img' });
  const cells = ['Active Replicas', 'Cold Start', 'Idle Cost', 'Headroom'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    rVal.textContent = `${state.rps} RPS`;
    btnZero.setAttribute('aria-pressed', String(state.scaleZero));
    btnOne.setAttribute('aria-pressed', String(!state.scaleZero));

    const capPerPod = 50;
    const minRep = state.scaleZero ? 0 : 1;
    const reps = state.rps === 0 ? minRep : Math.max(minRep, Math.ceil(state.rps / capPerPod));
    const coldStart = state.rps === 0 && state.scaleZero ? '1.5–4s on 1st req' : '0 ms (Warm)';
    const idleCost = state.scaleZero ? '$0 when idle' : '~$28/mo min';

    cells[0].value.textContent = String(reps);
    cells[1].value.textContent = coldStart;
    cells[2].value.textContent = idleCost;
    cells[3].value.textContent = `${reps * capPerPod} RPS cap`;
    status.textContent = `At ${state.rps} RPS (50 RPS/replica): ${reps} active replicas. ${state.scaleZero ? 'Scale-to-zero saves idle cost but adds cold-start latency.' : 'minReplicas=1 keeps a warm pod 24/7.'}`;

    svg.replaceChildren(
      ...Array.from({ length: Math.max(1, reps) }, (_, i) => s('rect', {
        x: 24 + i * 44, y: 46, width: 34, height: 34, rx: 5,
        fill: reps === 0 ? '#9ca3af' : '#10b981',
        'fill-opacity': reps === 0 ? '0.35' : '0.85'
      })),
      s('text', { x: 24, y: 112, 'font-size': '12', fill: 'currentColor' }, reps === 0 ? '0 active replicas (scaled to zero; wakes on HTTP/KEDA trigger)' : `${reps} running replicas serving ${state.rps} RPS`)
    );
  }

  render();
}
