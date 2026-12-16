import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { ANSCOMBE, olsFit, pointsOf, rss } from '../ml/ols.js';

export const SHEET = 'ml';
const T = PLAY_ML.ols;

// The picture: x from 0 to 20 and y from 0 to 14, which holds all four of Anscombe's sets with room for an outlier.
const W = 520;
const H = 340;
const PAD = { l: 40, r: 14, t: 12, b: 32 };
const XMAX = 20;
const YMAX = 14;
const sx = (x) => PAD.l + (x / XMAX) * (W - PAD.l - PAD.r);
const sy = (y) => H - PAD.b - (y / YMAX) * (H - PAD.t - PAD.b);
const dataX = (px) => ((px - PAD.l) / (W - PAD.l - PAD.r)) * XMAX;
const dataY = (py) => ((H - PAD.b - py) / (H - PAD.t - PAD.b)) * YMAX;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const f2 = (n) => { const t = n.toFixed(2); return t === '-0.00' ? '0.00' : t.replace('-', '−'); };

/** Least squares by hand: drag the points, watch the line, the squared errors and the two equations the line has to satisfy. */
export function mount(body) {
  let set = 'I';
  let points = pointsOf(set);
  let squares = false;
  let manual = { slope: 0.3, intercept: 5 };

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg', role: 'group', 'aria-label': T.label });
  const grid = s('g', { class: 'mlfit__grid', 'aria-hidden': 'true' });
  for (const x of [0, 5, 10, 15, 20]) grid.append(s('line', { x1: sx(x), x2: sx(x), y1: sy(0), y2: sy(YMAX) }), s('text', { x: sx(x), y: H - 10, 'text-anchor': 'middle' }, x));
  for (const y of [0, 5, 10]) grid.append(s('line', { x1: sx(0), x2: sx(XMAX), y1: sy(y), y2: sy(y) }), s('text', { x: PAD.l - 8, y: sy(y) + 4, 'text-anchor': 'end' }, y));
  const squaresG = s('g', { class: 'mlfit__squares', 'aria-hidden': 'true' });
  const residualsG = s('g', { class: 'mlfit__resid', 'aria-hidden': 'true' });
  const manualLine = s('line', { class: 'mlfit__manual', 'aria-hidden': 'true' });
  const fitLine = s('line', { class: 'mlfit__fit', 'aria-hidden': 'true' });
  const pointsG = s('g', { class: 'mlfit__points' });
  svg.append(grid, squaresG, residualsG, manualLine, fitLine, pointsG);

  const readout = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const eq = readout(T.line);
  const rssCell = readout(T.rss);
  const r2Cell = readout(T.r2);
  const sumCell = readout(T.sumE);
  const orthCell = readout(T.orth);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  const slider = (name, min, max, step, key) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: manual[key], 'aria-label': name, onInput: () => { manual[key] = +input.value; render(); } });
    return { input, value, key, node: h('label', {}, h('span', {}, name, value), input) };
  };
  const mSlope = slider(T.slope, -1, 2, 0.01, 'slope');
  const mIntercept = slider(T.intercept, -4, 12, 0.05, 'intercept');

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const setButtons = Object.keys(ANSCOMBE).map((name) => button(T.setLabel(name), () => { set = name; points = pointsOf(set); build(); render(); }));
  const squaresButton = button(T.squares, () => { squares = !squares; render(); });
  const outlierButton = button(T.outlier, () => {
    if (points.length < 30) points.push({ x: 12, y: 13 });
    build();
    render();
  });
  const resetButton = button(T.reset, () => { points = pointsOf(set); build(); render(); });
  const snap = button(T.snap, () => {
    const fit = olsFit(points);
    manual = { slope: fit.slope, intercept: fit.intercept };
    render();
  });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.sets), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.sets }, ...setButtons)), squaresButton, outlierButton, resetButton),
    h('div', { class: 'mlfit__stage' }, svg),
    h('div', { class: 'mlfit__grid4' }, eq.node, rssCell.node, r2Cell.node, sumCell.node, orthCell.node),
    h('div', { class: 'mlfit__manual-box' }, h('p', { class: 'mlfit__heading' }, T.manual), h('div', { class: 'hs-fields' }, mSlope.node, mIntercept.node), snap),
    status);

  /** One circle per point. A drag moves its own circle, so the pointer stays captured while the rest of the picture is redrawn. */
  function build() {
    pointsG.replaceChildren(...points.map((p) => {
      const dot = s('circle', { class: 'mlfit__dot', r: 7 });
      const hit = s('circle', { class: 'mlfit__hit', r: 19 });
      const g = s('g', { class: 'mlfit__pt', tabindex: 0, role: 'img' }, hit, dot);
      p.node = g;
      let drag = false;
      const move = (event) => {
        const box = svg.getBoundingClientRect();
        const px = ((event.clientX - box.left) / box.width) * W;
        const py = ((event.clientY - box.top) / box.height) * H;
        p.x = clamp(dataX(px), 0, XMAX);
        p.y = clamp(dataY(py), 0, YMAX);
        render();
      };
      g.addEventListener('pointerdown', (event) => { drag = true; g.setPointerCapture(event.pointerId); event.preventDefault(); move(event); });
      g.addEventListener('pointermove', (event) => { if (drag) move(event); });
      g.addEventListener('pointerup', () => { drag = false; });
      g.addEventListener('pointercancel', () => { drag = false; });
      g.addEventListener('keydown', (event) => {
        const step = event.shiftKey ? 1 : 0.2;
        const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
        if (!delta) return;
        event.preventDefault();
        p.x = clamp(p.x + delta[0], 0, XMAX);
        p.y = clamp(p.y + delta[1], 0, YMAX);
        render();
      });
      return g;
    }));
  }

  function render() {
    const fit = olsFit(points);
    points.forEach((p, i) => {
      p.node.setAttribute('transform', `translate(${sx(p.x)} ${sy(p.y)})`);
      p.node.setAttribute('aria-label', T.point(i + 1, f2(p.x), f2(p.y)));
    });
    const line = (el, slope, intercept) => { el.setAttribute('x1', sx(0)); el.setAttribute('y1', sy(intercept)); el.setAttribute('x2', sx(XMAX)); el.setAttribute('y2', sy(intercept + slope * XMAX)); };
    line(fitLine, fit.slope, fit.intercept);
    line(manualLine, manual.slope, manual.intercept);
    residualsG.replaceChildren(...points.map((p) => s('line', { x1: sx(p.x), x2: sx(p.x), y1: sy(p.y), y2: sy(fit.intercept + fit.slope * p.x) })));
    squaresG.replaceChildren(...(squares ? points.map((p) => {
      const top = sy(p.y);
      const bottom = sy(fit.intercept + fit.slope * p.x);
      const side = Math.abs(top - bottom);
      return s('rect', { x: sx(p.x), y: Math.min(top, bottom), width: side, height: side });
    }) : []));
    squaresButton.setAttribute('aria-pressed', String(squares));
    setButtons.forEach((b, k) => b.setAttribute('aria-pressed', String(Object.keys(ANSCOMBE)[k] === set && points.every((p, j) => j >= ANSCOMBE[set].x.length || (p.x === ANSCOMBE[set].x[j] && p.y === ANSCOMBE[set].y[j])) && points.length === ANSCOMBE[set].x.length)));
    eq.value.textContent = fit.defined ? `ŷ = ${f2(fit.intercept)} ${fit.slope < 0 ? '−' : '+'} ${f2(Math.abs(fit.slope))}x` : 'ŷ = ' + f2(fit.intercept);
    rssCell.value.textContent = f2(fit.rss);
    r2Cell.value.textContent = f2(fit.r2);
    sumCell.value.textContent = f2(fit.sum);
    orthCell.value.textContent = f2(fit.orth);
    for (const m of [mSlope, mIntercept]) {
      m.input.value = String(manual[m.key]);
      m.value.textContent = ' ' + f2(manual[m.key]);
      m.input.setAttribute('aria-valuetext', f2(manual[m.key]));
    }
    const gap = rss(points, manual.slope, manual.intercept) - fit.rss;
    status.textContent = (fit.defined ? '' : T.noSlope + ' ') + (gap < 0.005 ? T.tied : T.beaten(f2(gap)));
  }

  build();
  render();
}
