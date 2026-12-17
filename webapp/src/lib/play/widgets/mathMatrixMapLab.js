import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { FLOWERS, PRESETS, apply, det, extent, rank, singularValues, squareImage, verdict } from '../ml/m2MatrixMap.js';

export const SHEET = 'ml';
const T = PLAY_ML.m2matrix;

const W = 520;
const H = 340;
const f2 = (n) => { const t = n.toFixed(2); return t === '-0.00' ? '0.00' : t.replace('-', '−'); };

/** Four numbers make a 2 by 2 matrix; the picture shows the unit square, the images of the two basis vectors (its columns), and three real irises sent through it. */
export function mount(body) {
  const state = { m: [[1, 1], [1, -1]], preset: 'lesson', flowers: false };

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg m2mm__svg', role: 'img', 'aria-label': T.label });
  const sliders = [];
  const entries = [['a', 0, 0], ['b', 0, 1], ['c', 1, 0], ['d', 1, 1]];
  const sliderRow = h('div', { class: 'mlgd__eta m2mm__sliders' });
  for (const [name, i, j] of entries) {
    const value = h('b');
    const input = h('input', { type: 'range', min: -3, max: 3, step: 0.1, value: state.m[i][j], 'aria-label': T.entry(name), onInput: () => { state.m[i][j] = +input.value; state.preset = ''; render(); } });
    sliders.push({ input, value, i, j, name });
    sliderRow.append(h('label', {}, h('span', {}, T.entry(name), ' ', value), input));
  }
  const presetButtons = PRESETS.map((p) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.m = p.m.map((r) => r.slice()); state.preset = p.id; render(); } }, T.presets[p.id]));
  const viewButtons = [false, true].map((on) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.flowers = on; render(); } }, on ? T.viewFlowers : T.viewSquare));
  const readout = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const cells = { det: readout(T.det), rank: readout(T.rank), s1: readout(T.s1), s2: readout(T.s2) };
  const tableBody = h('tbody');
  const table = h('table', { class: 'mlsum__table' }, h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-controls m2mm__presets' }, ...presetButtons), sliderRow, h('div', { class: 'lec-field' }, h('span', {}, T.view), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.view }, ...viewButtons)), h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend),
    h('div', { class: 'mlfit__grid4' }, ...Object.values(cells).map((c) => c.node)), h('div', { class: 'mlbc__tablewrap' }, table), status);

  function render() {
    const m = state.m;
    sliders.forEach((sl) => { sl.input.value = m[sl.i][sl.j]; sl.value.textContent = f2(m[sl.i][sl.j]); });
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].id === state.preset)));
    viewButtons.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === state.flowers)));
    const E = extent(m, state.flowers);
    const sx = (x) => W / 2 + (x / E) * (W / 2 - 24);
    const sy = (y) => H / 2 - (y / E) * (H / 2 - 20);
    svg.replaceChildren();
    const grid = s('g', { class: 'mlfit__grid', 'aria-hidden': 'true' });
    for (let k = -E; k <= E; k++) {
      grid.append(s('line', { x1: sx(k), x2: sx(k), y1: sy(-E), y2: sy(E), class: k === 0 ? 'm2mm__axis' : '' }), s('line', { x1: sx(-E), x2: sx(E), y1: sy(k), y2: sy(k), class: k === 0 ? 'm2mm__axis' : '' }));
    }
    grid.append(s('text', { x: sx(E) - 4, y: sy(0) - 6, 'text-anchor': 'end' }, E), s('text', { x: sx(0) + 6, y: sy(E) + 12 }, E));
    svg.append(grid);
    const sq = squareImage(m);
    svg.append(s('polygon', { class: 'm2mm__square', points: sq.map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ') }));
    const arrow = (to, cls, label) => {
      svg.append(s('line', { class: cls, x1: sx(0), y1: sy(0), x2: sx(to[0]), y2: sy(to[1]) }), s('circle', { class: `${cls}__dot`, cx: sx(to[0]), cy: sy(to[1]), r: 4 }),
        s('text', { class: 'm2mm__label', x: sx(to[0]) + 7, y: sy(to[1]) - 7 }, label));
    };
    arrow([m[0][0], m[1][0]], 'm2mm__e1', 'e1');
    arrow([m[0][1], m[1][1]], 'm2mm__e2', 'e2');
    for (const f of state.flowers ? FLOWERS : []) {
      const out = apply(m, f.x);
      svg.append(s('circle', { class: 'm2mm__flower', cx: sx(out[0]), cy: sy(out[1]), r: 4.5 }), s('text', { class: 'm2mm__label', x: sx(out[0]) + 7, y: sy(out[1]) + 14 }, f.name.slice(0, 3)));
    }
    const [s1, s2] = singularValues(m);
    cells.det.value.textContent = f2(det(m));
    cells.rank.value.textContent = String(rank(m));
    cells.s1.value.textContent = f2(s1);
    cells.s2.value.textContent = f2(s2);
    tableBody.replaceChildren(...FLOWERS.map((f) => {
      const out = apply(m, f.x);
      return h('tr', {}, h('th', { scope: 'row' }, f.name), h('td', {}, `(${f.x[0].toFixed(1)}, ${f.x[1].toFixed(1)})`), h('td', {}, `(${f2(out[0])}, ${f2(out[1])})`));
    }));
    status.textContent = T.verdict[verdict(m)](f2(det(m)));
  }

  render();
}
