import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { DIGITS, FULL, SIZE, energy, reconstruct, relativeError, stored } from '../ml/m2SvdRank.js';

export const SHEET = 'ml';
const T = PLAY_ML.m2svd;

const CELL = 22;
const GAP = 40;
const W = SIZE * CELL * 2 + GAP + 20;
const H = SIZE * CELL + 56;
const f4 = (n) => n.toFixed(4);

/** One real 8 by 8 digit image and its copy rebuilt from the first k terms of its SVD, with the share of the image kept, the error and the numbers stored. */
export function mount(body) {
  const state = { digit: 8, k: 2 };

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg m2sv__svg', role: 'img', 'aria-label': T.label });
  const digitButtons = DIGITS.map((d) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.digit = d.digit; render(); } }, String(d.digit)));
  const value = h('b');
  const input = h('input', { type: 'range', min: 1, max: SIZE, step: 1, value: state.k, 'aria-label': T.rank, onInput: () => { state.k = +input.value; render(); } });
  const readout = (name) => { const v = h('b'); return { v, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), v) }; };
  const cells = { energy: readout(T.energy), error: readout(T.error), stored: readout(T.stored) };
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-field' }, h('span', {}, T.digit), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.digit }, ...digitButtons)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.rank, ' ', value), input)), h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend),
    h('div', { class: 'mlfit__grid4' }, ...Object.values(cells).map((c) => c.node)), status);

  const grid = (m, x0, y0, cls) => {
    const g = s('g', { class: cls });
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = Math.max(0, Math.min(16, m[r][c]));
        g.append(s('rect', { class: 'm2sv__cell', x: x0 + c * CELL, y: y0 + r * CELL, width: CELL - 1, height: CELL - 1, 'fill-opacity': (0.06 + (v / 16) * 0.94).toFixed(3) }));
      }
    }
    return g;
  };

  function render() {
    const d = DIGITS[state.digit];
    const k = state.k;
    digitButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.digit)));
    value.textContent = String(k);
    svg.replaceChildren(grid(d.image, 10, 22, 'm2sv__orig'), grid(reconstruct(d, k), 10 + SIZE * CELL + GAP, 22, 'm2sv__copy'));
    svg.append(s('text', { class: 'm2sv__label', x: 10, y: 14 }, T.original), s('text', { class: 'm2sv__label', x: 10 + SIZE * CELL + GAP, y: 14 }, T.copy(k)));
    const top = Math.max(...d.s);
    d.s.forEach((v, i) => {
      const bh = (v / top) * 26;
      svg.append(s('rect', { class: i < k ? 'm2sv__bar m2sv__bar--on' : 'm2sv__bar', x: 10 + i * (W - 20) / SIZE, y: SIZE * CELL + 56 - 6 - bh, width: (W - 20) / SIZE - 4, height: Math.max(1, bh) }));
    });
    cells.energy.v.textContent = f4(energy(d, k));
    cells.error.v.textContent = f4(relativeError(d, k));
    cells.stored.v.textContent = `${stored(k)} / ${FULL}`;
    status.textContent = stored(k) < FULL ? T.saves(k, stored(k)) : T.costs(k, stored(k));
  }

  render();
}
