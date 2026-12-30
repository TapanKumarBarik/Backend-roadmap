import { h, s } from '../dom.js';

export const SHEET = 'ml';

function alphaBar(schedule, t, T = 1000) {
  if (t <= 0) return 1.0;
  if (schedule === 'linear') {
    let ab = 1.0;
    for (let i = 1; i <= t; i++) {
      const beta = 1e-4 + ((0.02 - 1e-4) * (i - 1)) / (T - 1);
      ab *= 1 - beta;
    }
    return ab;
  }
  const f = (step) => Math.cos((((step / T) + 0.008) / 1.008) * (Math.PI / 2)) ** 2;
  return Math.max(1e-5, f(t) / f(0));
}

/** Interactive Diffusion noise schedule (Linear vs Cosine) and GAN Minimax vs Non-Saturating gradient explorer. */
export function mount(body) {
  const state = { t: 300, schedule: 'cosine', gan: 'nonsat' };

  const tVal = h('b');
  const tInput = h('input', {
    type: 'range',
    min: 0,
    max: 1000,
    step: 25,
    value: '300',
    'aria-label': 'Diffusion timestep t',
    onInput: () => { state.t = +tInput.value; render(); }
  });

  const btnLin = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.schedule = 'linear'; render(); } }, 'Linear');
  const btnCos = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.schedule = 'cosine'; render(); } }, 'Cosine');
  const btnMini = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.gan = 'minimax'; render(); } }, 'Minimax log(1−D)');
  const btnNonSat = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.gan = 'nonsat'; render(); } }, 'Non-Sat −log(D)');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Timestep ', tVal), tInput)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Schedule'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Diffusion schedule' }, btnLin, btnCos)),
    h('div', { class: 'lec-field' }, h('span', {}, 'GAN Loss'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'GAN generator loss' }, btnMini, btnNonSat))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['Signal ᾱ_t', 'Noise 1−ᾱ_t', 'SNR (dB)', 'GAN |∇| @ D=0.05'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    tVal.textContent = `t = ${state.t}`;
    btnLin.setAttribute('aria-pressed', String(state.schedule === 'linear'));
    btnCos.setAttribute('aria-pressed', String(state.schedule === 'cosine'));
    btnMini.setAttribute('aria-pressed', String(state.gan === 'minimax'));
    btnNonSat.setAttribute('aria-pressed', String(state.gan === 'nonsat'));

    const ab = alphaBar(state.schedule, state.t);
    const noise = 1 - ab;
    const snrDb = noise < 1e-6 ? '+∞' : ab < 1e-6 ? '−∞' : `${(10 * Math.log10(ab / noise)).toFixed(1)} dB`;

    // When D(G(z)) = sigma(z_D) -> 0.05:
    // Minimax: d/dz_D log(1 - sigma(z_D)) = -D = -0.05 (vanishing!)
    // Non-Saturating: d/dz_D (-log(sigma(z_D))) = -(1 - D) = -0.95 (strong!)
    const d0 = 0.05;
    const ganGrad = state.gan === 'minimax' ? d0 : 1 - d0;

    cells[0].value.textContent = ab.toFixed(3);
    cells[1].value.textContent = noise.toFixed(3);
    cells[2].value.textContent = snrDb;
    cells[3].value.textContent = `${ganGrad.toFixed(2)} (${state.gan === 'minimax' ? 'Vanishing' : 'Strong'})`;
    status.textContent = `${state.schedule.toUpperCase()} diffusion at t=${state.t}: signal ᾱ_t=${ab.toFixed(3)}, noise=${noise.toFixed(3)} (SNR ${snrDb}). GAN ${state.gan === 'minimax' ? 'Minimax' : 'Non-Saturating'} |∇|=${ganGrad.toFixed(2)} at D(G(z))=0.05.`;

    // Left: diffusion curve over t=0..1000
    const diffPts = [];
    for (let k = 0; k <= 20; k++) {
      const tk = k * 50;
      const ak = alphaBar(state.schedule, tk);
      diffPts.push(`${20 + (tk / 1000) * 220},${(145 - ak * 110).toFixed(1)}`);
    }
    const markerX = 20 + (state.t / 1000) * 220;
    const markerY = 145 - ab * 110;

    // Right: GAN |grad| over D in [0.02, 0.98]
    const ganPts = [];
    for (let k = 0; k <= 20; k++) {
      const d = 0.02 + k * 0.048;
      const g = state.gan === 'minimax' ? d : 1 - d;
      ganPts.push(`${280 + d * 215},${(145 - g * 110).toFixed(1)}`);
    }

    svg.replaceChildren(
      s('text', { x: 20, y: 18, 'font-size': '11', fill: 'currentColor' }, `Diffusion ᾱ_t (${state.schedule})`),
      s('line', { x1: 20, y1: 145, x2: 240, y2: 145, stroke: 'currentColor', 'stroke-opacity': '0.25' }),
      s('polyline', { points: diffPts.join(' '), fill: 'none', stroke: '#10b981', 'stroke-width': '2.2' }),
      s('line', { x1: markerX, y1: 30, x2: markerX, y2: 145, stroke: '#3b82f6', 'stroke-dasharray': '3 3' }),
      s('circle', { cx: markerX, cy: markerY, r: 4.5, fill: '#3b82f6' }),
      s('text', { x: 280, y: 18, 'font-size': '11', fill: 'currentColor' }, 'GAN |∇_G| vs D(G(z)) ∈ (0, 1)'),
      s('line', { x1: 280, y1: 145, x2: 495, y2: 145, stroke: 'currentColor', 'stroke-opacity': '0.25' }),
      s('polyline', { points: ganPts.join(' '), fill: 'none', stroke: state.gan === 'minimax' ? '#ef4444' : '#3b82f6', 'stroke-width': '2.2' }),
      s('circle', { cx: 280 + d0 * 215, cy: 145 - ganGrad * 110, r: 4.5, fill: state.gan === 'minimax' ? '#ef4444' : '#10b981' })
    );
  }

  render();
}
