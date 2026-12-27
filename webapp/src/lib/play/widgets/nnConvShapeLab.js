import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive 2D convolution output shape, parameter count, and MACs calculator. */
export function mount(body) {
  const state = { hIn: 32, k: 3, stride: 1, pad: 1 };

  const mkSlider = (label, min, max, key, unit = '') => {
    const val = h('b');
    const input = h('input', {
      type: 'range', min, max, step: 1, value: String(state[key]),
      'aria-label': label,
      onInput: () => { state[key] = +input.value; render(); }
    });
    return { wrap: h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, `${label} `, val), input)), val, unit };
  };

  const sH = mkSlider('Input H', 8, 64, 'hIn');
  const sK = mkSlider('Kernel K', 1, 7, 'k');
  const sS = mkSlider('Stride S', 1, 4, 'stride');
  const sP = mkSlider('Padding P', 0, 3, 'pad');

  const controls = h('div', { class: 'lec-controls' }, sH.wrap, sK.wrap, sS.wrap, sP.wrap);
  const svg = s('svg', { viewBox: '0 0 520 170', class: 'mlfit__svg', role: 'img' });
  const cells = ['Output Size', 'Params (3→64)', 'MACs (3→64)', 'Shape Rule'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    sH.val.textContent = `${state.hIn}×${state.hIn}`;
    sK.val.textContent = `${state.k}×${state.k}`;
    sS.val.textContent = String(state.stride);
    sP.val.textContent = String(state.pad);

    const out = Math.floor((state.hIn + 2 * state.pad - state.k) / state.stride) + 1;
    const valid = out > 0;
    const params = 64 * (3 * state.k * state.k + 1);
    const macs = valid ? out * out * 64 * 3 * state.k * state.k : 0;

    cells[0].value.textContent = valid ? `${out}×${out}` : 'Invalid';
    cells[1].value.textContent = params.toLocaleString();
    cells[2].value.textContent = valid ? `${(macs / 1e6).toFixed(2)}M` : '—';
    cells[3].value.textContent = out === state.hIn ? 'Same' : out < state.hIn ? 'Downsampled' : 'Expanded';
    status.textContent = `⌊(${state.hIn} + 2×${state.pad} − ${state.k}) / ${state.stride}⌋ + 1 = ${out}×${out}.`;

    const inBox = Math.min(120, state.hIn * 1.8);
    const outBox = valid ? Math.min(120, Math.max(8, out * 1.8)) : 8;
    svg.replaceChildren(
      s('rect', { x: 60, y: 85 - inBox / 2, width: inBox, height: inBox, rx: 4, fill: '#3b82f6', 'fill-opacity': '0.25', stroke: '#3b82f6', 'stroke-width': '2' }),
      s('text', { x: 60 + inBox / 2, y: 158, 'text-anchor': 'middle', 'font-size': '11', fill: 'currentColor' }, `Input ${state.hIn}×${state.hIn}`),
      s('text', { x: 245, y: 90, 'text-anchor': 'middle', 'font-size': '14', fill: 'currentColor' }, `Conv ${state.k}×${state.k}, s=${state.stride}, p=${state.pad}  →`),
      s('rect', { x: 340, y: 85 - outBox / 2, width: outBox, height: outBox, rx: 4, fill: valid ? '#10b981' : '#ef4444', 'fill-opacity': '0.3', stroke: valid ? '#10b981' : '#ef4444', 'stroke-width': '2' }),
      s('text', { x: 340 + outBox / 2, y: 158, 'text-anchor': 'middle', 'font-size': '11', fill: 'currentColor' }, valid ? `Output ${out}×${out}` : 'Invalid')
    );
  }

  render();
}
