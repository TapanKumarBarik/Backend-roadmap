import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { TARGETS, buildInterpolant, evaluate, maxError, parameterCount, tentCorners, tentFacts } from '../ml/nnApprox.js';

export const SHEET = 'ml';
const T = PLAY_ML.nnapx;

const W = 520;
const H = 300;
const BOX = { left: 44, right: 504, top: 16, bottom: 268 };
const RANGE = { sine: [-1.2, 1.2], parabola: [-0.1, 1.1], bump: [-0.1, 1.1], tent: [-0.1, 1.1] };
const MAX_UNITS = 32;
const MAX_DEPTH = 8;
const fmtErr = (e) => (e >= 0.1 ? e.toFixed(3) : e >= 0.001 ? e.toFixed(4) : e.toExponential(1));

/** Width: a one-hidden-layer ReLU network through a target at m + 1 points. Depth: the tent function composed k times. */
export function mount(body) {
  const state = { mode: 'width', target: 'sine', m: 4, k: 3 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const modeButtons = Object.keys(T.modes).map((k) => ({ k, node: button(T.modes[k], () => { state.mode = k; render(); }) }));
  const targetButtons = Object.keys(T.targets).map((k) => ({ k, node: button(T.targets[k], () => { state.target = k; render(); }) }));
  const targetField = h('div', { class: 'lec-field' }, h('span', {}, T.target), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.target }, ...targetButtons.map((b) => b.node)));

  const sizeValue = h('b');
  const sizeLabel = h('span');
  const sizeInput = h('input', { type: 'range', min: 1, max: MAX_UNITS, step: 1, value: state.m, onInput: () => {
    if (state.mode === 'width') state.m = +sizeInput.value; else state.k = +sizeInput.value;
    render();
  } });

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg nnapx__svg', role: 'img' });
  const layer = s('g', { 'aria-hidden': 'true' });
  svg.append(layer);
  const status = h('p', { class: 'lec-step__caption nnapx__say', role: 'status', 'aria-atomic': 'true' });
  const cells = Array.from({ length: 5 }, () => ({ span: h('span'), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 nnapx__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.mode), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.mode }, ...modeButtons.map((b) => b.node))),
      targetField),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, sizeLabel, ' ', sizeValue), sizeInput)),
    h('div', { class: 'mlfit__stage' }, svg),
    status,
    grid);

  const px = (x) => BOX.left + x * (BOX.right - BOX.left);
  const py = (y, [lo, hi]) => BOX.bottom - ((y - lo) / (hi - lo)) * (BOX.bottom - BOX.top);
  const path = (pts, range) => pts.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)} ${py(p.y, range).toFixed(1)}`).join(' ');

  function render() {
    const width = state.mode === 'width';
    const key = width ? state.target : 'tent';
    const range = RANGE[key];
    const parts = [];
    // frame and a zero line
    parts.push(s('rect', { class: 'nnapx__frame', x: BOX.left, y: BOX.top, width: BOX.right - BOX.left, height: BOX.bottom - BOX.top }));
    if (range[0] < 0) parts.push(s('line', { class: 'nnapx__zero', x1: BOX.left, x2: BOX.right, y1: py(0, range), y2: py(0, range) }));
    for (const v of [0, 0.5, 1]) parts.push(s('text', { class: 'nnapx__tick', x: px(v), y: BOX.bottom + 18, 'text-anchor': 'middle' }, String(v)));

    let say;
    let vals;
    if (width) {
      const f = TARGETS[state.target];
      const m = state.m;
      const model = buildInterpolant(f, m);
      const dense = Array.from({ length: 301 }, (_, j) => ({ x: j / 300, y: f(j / 300) }));
      const corners = [...model.kinks, 1].map((x) => ({ x, y: x === 1 ? f(1) : evaluate(model, x) }));
      const err = maxError(f, m);
      parts.push(s('path', { class: 'nnapx__target', d: path(dense, range), fill: 'none' }));
      parts.push(s('path', { class: 'nnapx__net', d: path(corners, range), fill: 'none' }));
      for (const c of corners) parts.push(s('circle', { class: 'nnapx__dot', cx: px(c.x), cy: py(c.y, range), r: m > 16 ? 2.5 : 4 }));
      say = T.widthSays(m, err, T.targets[state.target]);
      vals = [String(m), String(parameterCount(m)), String(m), fmtErr(err), (err * m * m).toFixed(3)];
      svg.setAttribute('aria-label', T.widthLabel(m, T.targets[state.target], fmtErr(err)));
    } else {
      const k = state.k;
      const corners = tentCorners(k);
      const facts = tentFacts(k);
      parts.push(s('path', { class: 'nnapx__net', d: path(corners, range), fill: 'none' }));
      if (k <= 5) for (const c of corners) parts.push(s('circle', { class: 'nnapx__dot', cx: px(c.x), cy: py(c.y, range), r: 4 }));
      say = T.depthSays(k, facts);
      vals = [String(k), String(facts.deepUnits), String(facts.pieces), String(facts.shallowAtLeast), String(facts.deepUnits + 1)];
      svg.setAttribute('aria-label', T.depthLabel(k, facts.pieces));
    }
    layer.replaceChildren(...parts);
    status.textContent = say;
    const names = width ? T.widthCells : T.depthCells;
    cells.forEach((c, i) => { c.span.textContent = names[i]; c.value.textContent = vals[i]; });

    modeButtons.forEach((b) => b.node.setAttribute('aria-pressed', String(state.mode === b.k)));
    targetButtons.forEach((b) => b.node.setAttribute('aria-pressed', String(state.target === b.k)));
    targetField.style.display = width ? '' : 'none';
    const size = width ? state.m : state.k;
    sizeInput.max = String(width ? MAX_UNITS : MAX_DEPTH);
    sizeInput.value = String(size);
    sizeInput.setAttribute('aria-valuetext', String(size));
    sizeInput.setAttribute('aria-label', width ? T.units : T.depth);
    sizeLabel.textContent = width ? T.units : T.depth;
    sizeValue.textContent = String(size);
  }

  render();
}
