import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive VAE ELBO & beta-VAE trade-off explorer: reconstruction vs KL divergence. */
export function mount(body) {
  const state = { beta: 1.0, sigma: 0.7, mu: 0.8 };

  const mkSlider = (label, min, max, step, key) => {
    const val = h('b');
    const input = h('input', {
      type: 'range', min, max, step, value: String(state[key]),
      'aria-label': label,
      onInput: () => { state[key] = +input.value; render(); }
    });
    return { wrap: h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, `${label} `, val), input)), val };
  };

  const sBeta = mkSlider('β weight', 0.1, 4.0, 0.1, 'beta');
  const sSig = mkSlider('Encoder σ', 0.1, 1.5, 0.05, 'sigma');
  const sMu = mkSlider('Encoder μ', 0.0, 2.0, 0.1, 'mu');

  const controls = h('div', { class: 'lec-controls' }, sBeta.wrap, sSig.wrap, sMu.wrap);
  const svg = s('svg', { viewBox: '0 0 520 165', class: 'mlfit__svg', role: 'img' });
  const cells = ['Recon MSE', 'KL(q || p)', 'β·KL Term', 'Latent Regime'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    sBeta.val.textContent = state.beta.toFixed(1);
    sSig.val.textContent = state.sigma.toFixed(2);
    sMu.val.textContent = state.mu.toFixed(1);

    const kl = 0.5 * (state.sigma ** 2 + state.mu ** 2 - 1 - Math.log(state.sigma ** 2));
    const recon = 0.08 + 0.35 * (state.sigma ** 2) + 0.12 * Math.max(0, 1 - state.mu * 0.4);
    const betaKl = state.beta * kl;
    const regime = kl < 0.05 ? 'Posterior Collapse' : state.beta > 2.0 ? 'High Disentanglement' : 'Balanced ELBO';

    cells[0].value.textContent = recon.toFixed(3);
    cells[1].value.textContent = kl.toFixed(3);
    cells[2].value.textContent = betaKl.toFixed(3);
    cells[3].value.textContent = regime;
    status.textContent = `KL = ${kl.toFixed(3)}, Recon = ${recon.toFixed(3)}, Total −ELBO = ${(recon + betaKl).toFixed(3)}.`;

    const wR = Math.min(300, recon * 180);
    const wK = Math.min(300, betaKl * 90);
    svg.replaceChildren(
      s('text', { x: 18, y: 50, 'font-size': '12', fill: 'currentColor' }, 'Recon Loss'),
      s('rect', { x: 120, y: 34, width: wR, height: 22, rx: 4, fill: '#3b82f6' }),
      s('text', { x: 128 + wR, y: 50, 'font-size': '11', fill: 'currentColor' }, recon.toFixed(3)),
      s('text', { x: 18, y: 105, 'font-size': '12', fill: 'currentColor' }, 'β · KL Term'),
      s('rect', { x: 120, y: 89, width: Math.max(4, wK), height: 22, rx: 4, fill: kl < 0.05 ? '#ef4444' : '#f59e0b' }),
      s('text', { x: 128 + Math.max(4, wK), y: 105, 'font-size': '11', fill: 'currentColor' }, betaKl.toFixed(3))
    );
  }

  render();
}
