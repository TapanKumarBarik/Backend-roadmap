import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { FLOWERS, fitSvm, marginWidth, violations } from '../ml/m3Svm.js';

export const SHEET = 'ml';
const T = PLAY_ML.m3margin;

const W = 520;
const H = 340;
const X0 = 46;
const X1 = 508;
const Y0 = 292;
const Y1 = 14;
const A_LOW = 2.9;
const A_HIGH = 7.1;
const B_LOW = 0.8;
const B_HIGH = 2.7;
const px = (a) => X0 + ((a - A_LOW) / (A_HIGH - A_LOW)) * (X1 - X0);
const py = (b) => Y0 - ((b - B_LOW) / (B_HIGH - B_LOW)) * (Y0 - Y1);
const f2 = (x) => x.toFixed(2);

/** A linear SVM on 100 real iris flowers: slide C, click a flower to delete it, and see which flowers move the line. */
export function mount(body) {
  const state = { logC: 0, removed: new Set() };
  const cache = new Map();
  const solve = (logC, removed) => {
    const key = `${logC.toFixed(2)}|${[...removed].sort((a, b) => a - b).join(',')}`;
    if (!cache.has(key)) {
      const index = FLOWERS.map((_, i) => i).filter((i) => !removed.has(i));
      const fit = fitSvm(index.map((i) => FLOWERS[i]), 10 ** logC);
      cache.set(key, { fit, index });
    }
    return cache.get(key);
  };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const value = h('b');
  const input = h('input', { type: 'range', min: -2, max: 2, step: 0.05, value: state.logC, 'aria-label': T.c, onInput: () => { state.logC = +input.value; render(); } });
  const slider = h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.c, ' ', value), input));
  const dropNon = button(T.dropOthers, () => {
    const { fit, index } = solve(state.logC, state.removed);
    const keep = new Set(fit.support.map((k) => index[k]));
    index.forEach((i) => { if (!keep.has(i)) state.removed.add(i); });
    render();
  });
  const restore = button(T.restore, () => { state.removed = new Set(); render(); });
  const controls = h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.actions), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.actions }, dropNon, restore)));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlsv__svg', role: 'img' });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlsv__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(slider, controls, h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  const label = (x, y, text, anchor = 'start') => s('text', { class: 'mlsv__label', x, y, 'text-anchor': anchor }, text);
  const lineAt = (fit, level) => {
    // the points of w . x + b = level inside the plot, as a pair of end points
    const [wa, wb] = fit.w;
    const at = (a) => (level - fit.b - wa * a) / wb;
    return { x1: px(A_LOW), y1: py(at(A_LOW)), x2: px(A_HIGH), y2: py(at(A_HIGH)) };
  };

  function render() {
    const { fit, index } = solve(state.logC, state.removed);
    const base = state.removed.size ? solve(state.logC, new Set()).fit : fit;
    const kept = index.map((i) => FLOWERS[i]);
    const v = violations(kept, fit);
    const supportIdx = new Set(fit.support.map((k) => index[k]));
    const C = 10 ** state.logC;
    const cText = C < 1 ? C.toFixed(2) : C < 10 ? C.toFixed(1) : String(Math.round(C));
    value.textContent = cText;
    input.value = state.logC;
    input.setAttribute('aria-valuetext', `C = ${C.toFixed(2)}`);
    svg.setAttribute('aria-label', T.summarySvg(cText, String(fit.support.length), String(kept.length)));
    svg.replaceChildren();

    // the street between the gutters, then the axes
    const up = lineAt(fit, 1);
    const down = lineAt(fit, -1);
    svg.append(s('polygon', { class: 'mlsv__street', points: `${up.x1},${up.y1} ${up.x2},${up.y2} ${down.x2},${down.y2} ${down.x1},${down.y1}` }));
    svg.append(s('line', { class: 'mlsv__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }), s('line', { class: 'mlsv__axis', x1: X0, x2: X0, y1: Y0, y2: Y1 }));
    for (const a of [3, 4, 5, 6, 7]) svg.append(label(px(a), Y0 + 16, String(a), 'middle'));
    for (const b of [1, 1.5, 2, 2.5]) svg.append(label(X0 - 6, py(b) + 4, String(b), 'end'));
    svg.append(label(X1, Y0 + 40, T.xAxis, 'end'), label(X0 + 6, 12, T.yAxis));
    for (const [level, cls] of [[1, 'mlsv__gutter'], [-1, 'mlsv__gutter'], [0, 'mlsv__line']]) {
      const l = lineAt(fit, level);
      svg.append(s('line', { class: cls, x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2 }));
    }
    FLOWERS.forEach((f, i) => {
      const gone = state.removed.has(i);
      const cls = `mlsv__dot ${f.y === 1 ? 'mlsv__dot--b' : 'mlsv__dot--a'}${gone ? ' mlsv__dot--gone' : ''}`;
      const dot = s('circle', { class: cls, cx: px(f.x[0]), cy: py(f.x[1]), r: 4.2, tabindex: 0, role: 'button', 'aria-pressed': String(gone), 'aria-label': T.flower(f.y === 1 ? T.virginica : T.versicolor, f.x[0], f.x[1], gone) });
      const toggle = () => { if (state.removed.has(i)) state.removed.delete(i); else state.removed.add(i); render(); };
      dot.addEventListener('click', toggle);
      dot.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      svg.append(dot);
      if (supportIdx.has(i)) svg.append(s('circle', { class: 'mlsv__ring', cx: px(f.x[0]), cy: py(f.x[1]), r: 8, 'pointer-events': 'none' }));
    });
    svg.append(s('circle', { class: 'mlsv__dot mlsv__dot--a mlsv__key', cx: X1 - 190, cy: 10, r: 4.2 }), label(X1 - 182, 14, T.versicolor));
    svg.append(s('circle', { class: 'mlsv__dot mlsv__dot--b mlsv__key', cx: X1 - 80, cy: 10, r: 4.2 }), label(X1 - 72, 14, T.virginica));

    const dw = Math.hypot(fit.w[0] - base.w[0], fit.w[1] - base.w[1]) / Math.hypot(base.w[0], base.w[1]);
    const vals = [`${fit.support.length} of ${kept.length}`, f2(marginWidth(fit.w)), `${v.inside}`, `${v.wrong}`, `(${f2(fit.w[0])}, ${f2(fit.w[1])})`, state.removed.size ? `${(dw * 100).toFixed(dw < 0.0005 ? 0 : 1)}%` : '-'];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    status.textContent = T.status({ C: cText, n: kept.length, removed: state.removed.size, sv: fit.support.length, margin: f2(marginWidth(fit.w)), inside: v.inside, wrong: v.wrong, change: state.removed.size ? (dw * 100).toFixed(dw < 0.0005 ? 0 : 1) : null });
  }

  render();
}
