import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { DATASETS, VIEWS, contour, curvature, gap, optimum, rate, run, stepsToShrink, viewOf } from '../ml/gd.js';

export const SHEET = 'ml';
const T = PLAY_ML.gd;

const W = 520;
const H = 340;
const PAD = { l: 58, r: 14, t: 12, b: 34 };
const PW = W - PAD.l - PAD.r;
const PH = H - PAD.t - PAD.b;
const LEVELS = 7; // contours, each a quarter of the one outside it
const MAX_DRAWN = 1500;
const MAX_STEPS = 200000;
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

let counter = 0;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 3 significant digits; big and small numbers as m×10ⁿ. */
function fmt(x) {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e5 || a < 1e-3) {
    const [m, e] = x.toExponential(2).split('e');
    return `${m.replace('-', '−')}×10${[...String(parseInt(e, 10))].map((c) => SUP[c]).join('')}`;
  }
  return String(Number(x.toPrecision(3))).replace('-', '−');
}

/** A factor just under 1 (a rate of 0.9999996) written as 1 − 4×10⁻⁷, so that the part that matters is visible. */
const fmtFactor = (x) => (x > 0.999 && x < 1 ? `1 − ${fmt(1 - x)}` : fmt(x));

/** About four round tick values inside [lo, hi]. */
function ticks(lo, hi) {
  const span = hi - lo;
  const raw = span / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((m) => m >= raw) || power * 10;
  const out = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + step * 1e-9; t += step) out.push(Math.abs(t) < step * 1e-9 ? 0 : t);
  return out;
}

/** Gradient descent on the mean squared error of a line, drawn on the loss surface: how the units of x decide how long the walk takes. */
export function mount(body) {
  const id = `mlgd-${++counter}`;
  const state = { data: 'five', view: 'raw', eta: 0.05, taken: 30, start: { b: 0, w: 0 } };
  let win = { b0: 0, b1: 1, w0: 0, w1: 1, free: false };

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlgd__svg', role: 'group', 'aria-label': T.label, tabindex: 0 });
  const clip = s('clipPath', { id: `${id}-clip` }, s('rect', { x: PAD.l, y: PAD.t, width: PW, height: PH }));
  const gridG = s('g', { class: 'mlfit__grid', 'aria-hidden': 'true' });
  const contoursG = s('g', { class: 'mlgd__contours', 'clip-path': `url(#${id}-clip)`, 'aria-hidden': 'true' });
  const pathLine = s('path', { class: 'mlgd__path', 'clip-path': `url(#${id}-clip)`, 'aria-hidden': 'true' });
  const marksG = s('g', { class: 'mlgd__marks', 'aria-hidden': 'true' });
  const freeNote = s('text', { class: 'mlgd__note', x: W - PAD.r - 4, y: PAD.t + 14, 'text-anchor': 'end', 'aria-hidden': 'true' });
  svg.append(clip, gridG, contoursG, pathLine, marksG, freeNote);

  const px = (b) => PAD.l + ((b - win.b0) / (win.b1 - win.b0)) * PW;
  const py = (w) => H - PAD.b - ((w - win.w0) / (win.w1 - win.w0)) * PH;
  const pbOf = (x) => win.b0 + ((x - PAD.l) / PW) * (win.b1 - win.b0);
  const pwOf = (y) => win.w0 + ((H - PAD.b - y) / PH) * (win.w1 - win.w0);
  const clampPx = (v) => clamp(v, -1e5, 1e5);

  const readout = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const kappa = readout(T.kappa);
  const limit = readout(T.limit);
  const bestCell = readout(T.bestStep);
  const taken = readout(T.taken);
  const left = readout(T.left);
  const cut = readout(T.cut);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  const etaValue = h('b');
  const etaInput = h('input', { type: 'range', min: -9, max: 1, step: 0.01, 'aria-label': T.eta, onInput: () => { state.eta = 10 ** +etaInput.value; render(); } });
  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labels, key, pick) => {
    const buttons = keys.map((k) => button(labels[k], () => pick(k)));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const dataSeg = seg(T.data, Object.keys(DATASETS), T.datasets, 'data', (k) => { state.data = k; state.view = 'raw'; reset(); });
  const viewSeg = seg(T.views, VIEWS, T.view, 'view', (k) => { state.view = k; reset(); });
  const bestButton = button(T.best, () => { state.eta = curvature(current()).best; render(); });
  const overButton = button(T.over, () => { state.eta = curvature(current()).limit * 1.05; render(); });
  const moreButtons = [1, 10, 100, 1000].map((n) => button(T.more(n), () => { state.taken = Math.min(MAX_STEPS, state.taken + n); render(); }));
  const resetButton = button(T.reset, () => { state.taken = 0; render(); });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, dataSeg.node, viewSeg.node),
    h('div', { class: 'mlfit__stage' }, svg),
    h('p', { class: 'mlgd__hint' }, T.hint),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.eta, ' ', etaValue), etaInput), bestButton, overButton),
    h('div', { class: 'lec-controls' }, ...moreButtons, resetButton),
    h('div', { class: 'mlfit__grid4' }, kappa.node, limit.node, bestCell.node, taken.node, left.node, cut.node),
    status);

  function current() { return viewOf(DATASETS[state.data], state.view); }

  /** The window is fixed when the data or the units change, so dragging the start does not move the picture under the pointer. */
  function fitWindow() {
    const v = current();
    const curve = curvature(v);
    const at = optimum(v);
    const spanB = Math.max(Math.abs(state.start.b - at.b) / 2 * 1.5, 0.05 * Math.abs(at.b), 1e-9);
    const spanW = Math.max(Math.abs(state.start.w - at.w) / 2 * 1.5, 0.05 * Math.abs(at.w), 1e-9);
    const midB = (state.start.b + at.b) / 2;
    const midW = (state.start.w + at.w) / 2;
    const free = curve.kappa > 50;
    if (free) win = { b0: midB - spanB, b1: midB + spanB, w0: midW - spanW, w1: midW + spanW, free };
    else {
      const unit = Math.max((2 * spanB) / PW, (2 * spanW) / PH);
      win = { b0: midB - (unit * PW) / 2, b1: midB + (unit * PW) / 2, w0: midW - (unit * PH) / 2, w1: midW + (unit * PH) / 2, free };
    }
  }

  /** New data or new units: start from zero weights, take the best step for these units, walk 30 steps. */
  function reset() {
    state.start = { b: 0, w: 0 };
    state.taken = 30;
    state.eta = curvature(current()).best;
    fitWindow();
    render();
  }

  function moveStart(event) {
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    const y = ((event.clientY - box.top) / box.height) * H;
    state.start = { b: clamp(pbOf(x), win.b0, win.b1), w: clamp(pwOf(y), win.w0, win.w1) };
    render();
  }
  let dragging = false;
  svg.addEventListener('pointerdown', (event) => { dragging = true; svg.setPointerCapture(event.pointerId); event.preventDefault(); moveStart(event); });
  svg.addEventListener('pointermove', (event) => { if (dragging) moveStart(event); });
  svg.addEventListener('pointerup', () => { dragging = false; });
  svg.addEventListener('pointercancel', () => { dragging = false; });
  svg.addEventListener('keydown', (event) => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const k = event.shiftKey ? 0.2 : 0.04;
    state.start = { b: clamp(state.start.b + delta[0] * k * (win.b1 - win.b0), win.b0, win.b1), w: clamp(state.start.w + delta[1] * k * (win.w1 - win.w0), win.w0, win.w1) };
    render();
  });

  const polyline = (points) => points.map((p, i) => `${i ? 'L' : 'M'}${clampPx(px(p.b)).toFixed(1)} ${clampPx(py(p.w)).toFixed(1)}`).join('');

  function render() {
    const v = current();
    const curve = curvature(v);
    const at = optimum(v);
    state.eta = clamp(state.eta, 1e-9, 10);
    const result = run(v, state.start, state.eta, state.taken);
    const path = result.path;
    const last = path[path.length - 1];
    const gap0 = gap(v, at, state.start.b, state.start.w);

    // the picture
    gridG.replaceChildren();
    for (const t of ticks(win.b0, win.b1)) gridG.append(s('line', { x1: px(t), x2: px(t), y1: PAD.t, y2: H - PAD.b }), s('text', { x: px(t), y: H - 16, 'text-anchor': 'middle' }, fmt(t)));
    for (const t of ticks(win.w0, win.w1)) gridG.append(s('line', { x1: PAD.l, x2: W - PAD.r, y1: py(t), y2: py(t) }), s('text', { x: PAD.l - 6, y: py(t) + 4, 'text-anchor': 'end' }, fmt(t)));
    gridG.append(s('text', { x: PAD.l + PW / 2, y: H - 2, 'text-anchor': 'middle', class: 'mlgd__axis' }, T.axisB), s('text', { x: 12, y: PAD.t + PH / 2, 'text-anchor': 'middle', class: 'mlgd__axis', transform: `rotate(-90 12 ${PAD.t + PH / 2})` }, T.axisW));
    freeNote.textContent = win.free ? T.free : '';
    contoursG.replaceChildren();
    if (gap0 > 1e-18) {
      for (let k = 0; k < LEVELS; k++) contoursG.append(s('path', { d: `${polyline(contour(v, at, curve, gap0 * 0.25 ** k))}Z`, class: k === 0 ? 'mlgd__contour mlgd__contour--first' : 'mlgd__contour' }));
    }
    const stride = Math.max(1, Math.ceil(path.length / MAX_DRAWN));
    const drawn = path.filter((_, i) => i % stride === 0 || i === path.length - 1);
    pathLine.setAttribute('d', polyline(drawn));
    marksG.replaceChildren(
      s('circle', { class: 'mlgd__start', cx: px(state.start.b), cy: py(state.start.w), r: 6 }),
      s('text', { x: px(state.start.b) + 9, y: py(state.start.w) - 8 }, T.start),
      s('path', { class: 'mlgd__min', d: `M${px(at.b) - 6} ${py(at.w) - 6}l12 12m0 -12l-12 12` }),
      s('text', { x: px(at.b) + 9, y: py(at.w) + 16 }, T.minimum));
    if (path.length > 1) marksG.append(s('circle', { class: 'mlgd__end', cx: clampPx(px(last.b)), cy: clampPx(py(last.w)), r: 5 }));

    // the numbers
    const r = rate(state.eta, curve);
    const predicted = stepsToShrink(state.eta, curve);
    const errorLeft = result.blown ? Infinity : Math.sqrt(gap(v, at, last.b, last.w) / gap0);
    etaInput.value = String(Math.log10(state.eta));
    etaValue.textContent = `${fmt(state.eta)}  (${fmt(state.eta / curve.limit)} × the limit)`;
    etaInput.setAttribute('aria-valuetext', fmt(state.eta));
    kappa.value.textContent = fmt(curve.kappa);
    limit.value.textContent = fmt(curve.limit);
    bestCell.value.textContent = fmt(curve.best);
    taken.value.textContent = result.blown ? `${path.length - 1} (overflow)` : (path.length - 1).toLocaleString('en-US');
    left.value.textContent = gap0 > 1e-18 ? fmtFactor(errorLeft) : '0';
    cut.value.textContent = Number.isFinite(predicted) ? Math.ceil(predicted).toLocaleString('en-US') : T.never;
    for (const sg of [dataSeg, viewSeg]) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(sg.keys[i] === state[sg.key])));
    if (result.blown) status.textContent = T.blown(fmt(curve.limit), path.length - 1);
    else if (r >= 1) status.textContent = T.growing(fmt(curve.limit));
    else if (curve.kappa < 1 + 1e-6 && r < 1e-6) status.textContent = T.exact;
    else if (gap0 > 1e-18 && errorLeft < 1e-3) status.textContent = T.done((path.length - 1).toLocaleString('en-US'));
    else if (predicted > 5000) status.textContent = T.crawling(fmtFactor(r), Math.ceil(predicted).toLocaleString('en-US'));
    else status.textContent = T.going(fmtFactor(r));
  }

  reset();
}
