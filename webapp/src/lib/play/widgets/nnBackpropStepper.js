import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { EXAMPLE, NAMES, backward, loss, maxGradientGap, update } from '../ml/nnBackprop.js';

export const SHEET = 'ml';
const T = PLAY_ML.nnbp;

const W = 520;
const H = 300;
const NODES = {
  x0: { x: 70, y: 100 },
  x1: { x: 70, y: 200 },
  h0: { x: 260, y: 100 },
  h1: { x: 260, y: 200 },
  o: { x: 450, y: 150 }
};
// Edge k of the picture carries parameter EDGES[k].param (W1 row by row, then W2).
const EDGES = [
  { from: 'x0', to: 'h0', param: 0 },
  { from: 'x0', to: 'h1', param: 1 },
  { from: 'x1', to: 'h0', param: 2 },
  { from: 'x1', to: 'h1', param: 3 },
  { from: 'h0', to: 'o', param: 6 },
  { from: 'h1', to: 'o', param: 7 }
];
const sign = (v) => (v < 0 ? '−' : '');
const f3 = (v) => { const t = Math.abs(v) < 0.0005 ? '0.000' : Math.abs(v).toFixed(3); return (t === '0.000' ? '' : sign(v)) + t; };
const f4 = (v) => { const t = Math.abs(v) < 0.00005 ? '0.0000' : Math.abs(v).toFixed(4); return (t === '0.0000' ? '' : sign(v)) + t; };

/** Backpropagation, one stage at a time, on the 2-2-1 network of the lesson: forward values, then the deltas from the output back, then the gradients, then one update. */
export function mount(body) {
  const state = { theta: EXAMPLE.theta.slice(), y: EXAMPLE.y, act: 'sigmoid', rate: 0.5, step: 0, updates: 0, check: null };
  const x = EXAMPLE.x;
  let pass = null;

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const targetButtons = [0, 1].map((v) => ({ v, node: button(T.targetLabel(v), () => { state.y = v; restart(); }) }));
  const actButtons = Object.keys(T.acts).map((k) => ({ k, node: button(T.acts[k], () => { state.act = k; restart(); }) }));
  const rateValue = h('b');
  const rateInput = h('input', { type: 'range', min: 0.1, max: 3, step: 0.1, value: state.rate, 'aria-label': T.rate, onInput: () => { state.rate = +rateInput.value; render(); } });

  const prev = button(T.prev, () => { state.step = Math.max(0, state.step - 1); render(); });
  const next = button(T.next, () => { state.step = Math.min(T.steps.length - 1, state.step + 1); render(); });
  const apply = button(T.apply, () => {
    state.theta = update(state.theta, pass.grads, state.rate);
    state.updates += 1;
    state.step = 0;
    state.check = null;
    render();
  });
  const checkButton = button(T.check, () => { state.check = maxGradientGap(state.theta, x, state.y, state.act); render(); });
  const resetButton = button(T.reset, () => { state.theta = EXAMPLE.theta.slice(); state.updates = 0; restart(); });

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg nnbp__svg', role: 'img' });
  const edgeG = s('g', { 'aria-hidden': 'true' });
  const nodeG = s('g', { 'aria-hidden': 'true' });
  svg.append(edgeG, nodeG);

  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 nnbp__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const table = h('div', { class: 'nnbp__table', role: 'table', 'aria-label': T.tableLabel });
  const status = h('p', { class: 'lec-step__caption nnbp__say', role: 'status', 'aria-atomic': 'true' });
  const checkLine = h('p', { class: 'mlgd__hint', role: 'status' });
  const stepLine = h('p', { class: 'nnbp__stepno' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.target), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.target }, ...targetButtons.map((b) => b.node))),
      h('div', { class: 'lec-field' }, h('span', {}, T.hidden), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.hidden }, ...actButtons.map((b) => b.node))),
      resetButton),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.rate, ' ', rateValue), rateInput)),
    h('div', { class: 'lec-controls nnbp__nav' }, prev, next, apply, checkButton),
    stepLine,
    h('div', { class: 'mlfit__stage' }, svg),
    status,
    grid,
    table,
    checkLine);

  function restart() { state.step = 0; state.check = null; render(); }

  const text = (cls, px, py, content, anchor = 'middle') => s('text', { class: cls, x: px, y: py, 'text-anchor': anchor }, content);

  function render() {
    pass = backward(state.theta, x, state.y, state.act);
    const k = state.step;
    const grads = pass.grads;
    const maxGrad = Math.max(...grads.map(Math.abs), 1e-9);

    // edges: width follows the gradient once the gradients are known
    edgeG.replaceChildren(...EDGES.map((e) => {
      const a = NODES[e.from];
      const b = NODES[e.to];
      const showGrad = k >= 5;
      const width = showGrad ? 1.5 + 7 * Math.abs(grads[e.param]) / maxGrad : 2;
      const cls = showGrad ? (grads[e.param] < 0 ? 'nnbp__edge nnbp__edge--neg' : 'nnbp__edge nnbp__edge--pos') : 'nnbp__edge';
      return s('line', { class: cls, x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'stroke-width': width });
    }));

    // nodes: a value inside, a delta above once it is known
    const node = (id, inside, delta, on) => {
      const p = NODES[id];
      const g = s('g', {});
      g.append(s('circle', { class: `nnbp__node${on ? ' nnbp__node--on' : ''}`, cx: p.x, cy: p.y, r: 30 }));
      g.append(text('nnbp__val', p.x, p.y + 5, inside));
      if (delta != null) g.append(text('nnbp__delta', p.x, p.y - 38, delta));
      return g;
    };
    nodeG.replaceChildren(
      node('x0', f3(x[0]), null, k === 0),
      node('x1', f3(x[1]), null, k === 0),
      node('h0', k >= 1 ? f3(pass.a1[0]) : '', k >= 4 ? `δ ${f3(pass.delta1[0])}` : null, k === 1 || k === 4),
      node('h1', k >= 1 ? f3(pass.a1[1]) : '', k >= 4 ? `δ ${f3(pass.delta1[1])}` : null, k === 1 || k === 4),
      node('o', k >= 2 ? f3(pass.a2) : '', k >= 3 ? `δ ${f3(pass.delta2)}` : null, k === 2 || k === 3),
      text('nnbp__tag', NODES.x0.x, 26, T.layers[0]), text('nnbp__tag', NODES.h0.x, 26, T.layers[1]), text('nnbp__tag', NODES.o.x, 26, T.layers[2]),
      text('nnbp__tag', NODES.o.x, H - 12, `${T.target} ${state.y}`));
    svg.setAttribute('aria-label', T.svgLabel(k + 1, T.steps.length));

    stepLine.textContent = T.stepOf(k + 1, T.steps.length, T.steps[k].title);
    status.textContent = T.steps[k].say({ x, y: state.y, pass, theta: state.theta, rate: state.rate, f: f4, act: T.acts[state.act] });
    prev.disabled = k === 0;
    next.disabled = k === T.steps.length - 1;
    apply.style.display = k === T.steps.length - 1 ? '' : 'none';
    targetButtons.forEach((b) => b.node.setAttribute('aria-pressed', String(state.y === b.v)));
    actButtons.forEach((b) => b.node.setAttribute('aria-pressed', String(state.act === b.k)));
    rateValue.textContent = state.rate.toFixed(1);
    rateInput.value = String(state.rate);
    rateInput.setAttribute('aria-valuetext', state.rate.toFixed(1));

    const nextTheta = update(state.theta, grads, state.rate);
    const lossNext = loss(nextTheta, x, state.y, state.act);
    const vals = [
      k >= 2 ? f4(pass.loss) : '–',
      k >= 2 ? f4(pass.a2) : '–',
      k >= 3 ? f4(pass.delta2) : '–',
      k >= 4 ? `${f4(pass.delta1[0])}, ${f4(pass.delta1[1])}` : '–',
      k >= 6 ? f4(lossNext) : '–',
      String(state.updates)
    ];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });

    table.replaceChildren(
      h('div', { class: 'nnbp__row nnbp__row--head', role: 'row' }, ...T.columns.map((c) => h('span', { role: 'columnheader' }, c))),
      ...NAMES.map((name, i) => h('div', { class: 'nnbp__row', role: 'row' },
        h('span', { role: 'cell' }, name),
        h('span', { role: 'cell' }, f4(state.theta[i])),
        h('span', { role: 'cell' }, k >= 5 ? f4(grads[i]) : '–'),
        h('span', { role: 'cell' }, k >= 6 ? f4(nextTheta[i]) : '–'))));
    checkLine.textContent = state.check == null ? '' : T.checkSays(NAMES.length * 2, state.check.toExponential(1));
  }

  render();
}
