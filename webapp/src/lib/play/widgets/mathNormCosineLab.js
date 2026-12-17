import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { FIXED, QUERY, fromPolar, measures, ranking } from '../ml/m2NormCosine.js';

export const SHEET = 'ml';
const T = PLAY_ML.m2norm;

const W = 520;
const H = 340;
const E = 11; // the picture shows x from -1 to 11 and y from -1 to 9 (roughly)
const sx = (x) => 40 + ((x + 1) / (E + 1)) * (W - 56);
const sy = (y) => H - 28 - ((y + 1) / (E - 1)) * (H - 44);
const f2 = (n) => { const t = n.toFixed(2); return t === '-0.00' ? '0.00' : t.replace('-', '−'); };

/** One query, two fixed candidates and a third that you place by angle and length: the Euclidean ranking, the cosine ranking and the dot-product ranking side by side. */
export function mount(body) {
  const state = { angle: 70, length: 3 };

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg m2nc__svg', role: 'img', 'aria-label': T.label });
  const slider = (name, key, min, max, step, unit) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: state[key], 'aria-label': name, onInput: () => { state[key] = +input.value; render(); } });
    return { input, value, unit, key, node: h('label', {}, h('span', {}, name, ' ', value), input) };
  };
  const angle = slider(T.angle, 'angle', 0, 180, 1, '°');
  const length = slider(T.length, 'length', 0.5, 12, 0.5, '');
  const readout = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const cells = { dot: readout(T.dot), cosine: readout(T.cosine), angle: readout(T.angleOut), l2: readout(T.l2), l1: readout(T.l1), linf: readout(T.linf) };
  const tableBody = h('tbody');
  const table = h('table', { class: 'mlsum__table' }, h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'mlgd__eta' }, angle.node, length.node), h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend),
    h('div', { class: 'mlfit__grid4' }, ...Object.values(cells).map((c) => c.node)), h('div', { class: 'mlbc__tablewrap' }, table), status);

  function render() {
    const c = { id: 'C', v: fromPolar(state.angle, state.length) };
    const all = [...FIXED, c];
    for (const sl of [angle, length]) sl.value.textContent = sl.key === 'angle' ? `${state.angle}°` : f2(state.length);
    svg.replaceChildren();
    const grid = s('g', { class: 'mlfit__grid', 'aria-hidden': 'true' });
    for (let k = 0; k <= E; k += 2) grid.append(s('line', { x1: sx(k), x2: sx(k), y1: sy(-1), y2: sy(E - 2) }), s('text', { x: sx(k), y: H - 10, 'text-anchor': 'middle' }, k));
    for (let k = 0; k <= E - 2; k += 2) grid.append(s('line', { x1: sx(-1), x2: sx(E), y1: sy(k), y2: sy(k) }), s('text', { x: 34, y: sy(k) + 4, 'text-anchor': 'end' }, k));
    svg.append(grid);
    const arrow = (v, cls, label) => svg.append(s('line', { class: cls, x1: sx(0), y1: sy(0), x2: sx(v[0]), y2: sy(v[1]) }), s('circle', { class: `${cls}__dot`, cx: sx(v[0]), cy: sy(v[1]), r: 4.5 }), s('text', { class: 'm2nc__label', x: sx(v[0]) + 7, y: sy(v[1]) - 7 }, label));
    arrow(QUERY, 'm2nc__q', 'q');
    arrow(FIXED[0].v, 'm2nc__a', 'A');
    arrow(FIXED[1].v, 'm2nc__b', 'B');
    arrow(c.v, 'm2nc__c', 'C');
    const m = measures(QUERY, c.v);
    cells.dot.value.textContent = f2(m.dot);
    cells.cosine.value.textContent = f2(m.cosine);
    cells.angle.value.textContent = `${m.angle.toFixed(1)}°`;
    cells.l2.value.textContent = f2(m.l2);
    cells.l1.value.textContent = f2(m.l1);
    cells.linf.value.textContent = f2(m.linf);
    const rules = ['euclid', 'cosine', 'dot'];
    const ranks = rules.map((r) => ranking(QUERY, all, r));
    tableBody.replaceChildren(...rules.map((r, i) => h('tr', {}, h('th', { scope: 'row' }, T.rules[r]), ...ranks[i].map((id) => h('td', {}, id)))));
    status.textContent = ranks[0][0] === ranks[1][0] ? T.agree(ranks[0][0]) : T.disagree(ranks[0][0], ranks[1][0]);
  }

  render();
}
