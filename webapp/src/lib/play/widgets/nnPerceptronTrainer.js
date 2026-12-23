import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { DATASETS, bestMargin, initial, lineEnds, nextUpdate, orderSpread, radius, rng, runToEnd, score } from '../ml/nnPerceptron.js';

export const SHEET = 'ml';
const T = PLAY_ML.nnpt;

const W = 520;
const H = 340;
const PAD = { l: 38, r: 12, t: 12, b: 30 };
const CAP = 2000;
const f = (n, d = 2) => { const t = n.toFixed(d); return (t === '-0.00' || t === '-0.0' ? t.slice(1) : t).replace('-', '−'); };
const signed = (n) => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(1);

/** The perceptron rule one update at a time on a few small datasets, with Novikoff's bound next to the count. */
export function mount(body) {
  let name = 'wide';
  let shuffleSeed = 0; // 0: the order the points are listed in
  let state = initial();
  let spread = null;
  const cache = {};

  const data = () => DATASETS[name];
  const info = () => (cache[name] ||= (() => {
    const { points } = data();
    const { gamma } = bestMargin(points);
    return { R: radius(points), gamma, bound: gamma > 0 ? (radius(points) / gamma) ** 2 : null };
  })());
  const order = () => {
    const idx = data().points.map((_, i) => i);
    if (!shuffleSeed) return idx;
    const random = rng(shuffleSeed);
    for (let i = idx.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
  };

  const sx = (x) => PAD.l + ((x - data().box[0]) / (data().box[1] - data().box[0])) * (W - PAD.l - PAD.r);
  const sy = (y) => H - PAD.b - ((y - data().box[2]) / (data().box[3] - data().box[2])) * (H - PAD.t - PAD.b);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg nnpt__svg', role: 'img', 'aria-label': T.label });
  const gridG = s('g', { class: 'mlfit__grid', 'aria-hidden': 'true' });
  const lineG = s('g', { 'aria-hidden': 'true' });
  const pointsG = s('g', { 'aria-hidden': 'true' });
  svg.append(gridG, lineG, pointsG);

  const cell = (name2) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name2), value) }; };
  const cells = T.cells.map(cell);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const orderLine = h('p', { class: 'nnpt__orders', role: 'status', 'aria-atomic': 'true' });

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const setButtons = Object.keys(DATASETS).map((key) => ({ key, node: button(T.sets[key], () => { name = key; reset(); }) }));
  const orderButtons = [
    { key: 'listed', node: button(T.listed, () => { shuffleSeed = 0; reset(); }) },
    { key: 'shuffled', node: button(T.shuffled, () => { shuffleSeed += 1; reset(); }) }
  ];
  const nextButton = button(T.next, () => { advance(1); });
  const passButton = button(T.pass, () => { advance(data().points.length); });
  const endButton = button(T.end, () => { state = runToEnd(data().points, order(), CAP); render(); });
  const resetButton = button(T.reset, () => reset());
  const tryButton = button(T.tryOrders, () => {
    spread = orderSpread(data().points, 100, 1, CAP);
    render();
  });

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.data), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.data }, ...setButtons.map((b) => b.node))),
      h('div', { class: 'lec-field' }, h('span', {}, T.order), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.order }, ...orderButtons.map((b) => b.node)))),
    h('div', { class: 'lec-controls' }, nextButton, passButton, endButton, resetButton),
    h('div', { class: 'mlfit__stage' }, svg),
    h('div', { class: 'mlfit__grid4 nnpt__grid' }, ...cells.map((c) => c.node)),
    status,
    h('div', { class: 'lec-controls' }, tryButton),
    orderLine);

  function reset() {
    state = initial();
    spread = null;
    render(T.fresh(data().points.length));
  }

  /** Apply the next `looks` points of the walk: stop at the first mistake (one update per press of "Next update"; "one pass" keeps going until the pass is done). */
  function advance(looks) {
    const { points } = data();
    const ord = order();
    if (looks === 1) {
      state = nextUpdate(state, points, ord);
    } else {
      const target = state.epochs + 1;
      let guard = 0;
      while (!state.converged && state.epochs < target && guard < looks * 4 + 10) { state = nextUpdate(state, points, ord); guard += 1; }
    }
    render();
  }

  function render(message) {
    const d = data();
    const { points, box, ticks } = d;
    const n = points.length;
    gridG.replaceChildren(
      ...ticks.flatMap((t) => [
        s('line', { x1: sx(t), x2: sx(t), y1: sy(box[2]), y2: sy(box[3]) }),
        s('line', { x1: sx(box[0]), x2: sx(box[1]), y1: sy(t), y2: sy(t) }),
        s('text', { x: sx(t), y: H - 10, 'text-anchor': 'middle' }, String(t)),
        s('text', { x: PAD.l - 6, y: sy(t) + 4, 'text-anchor': 'end' }, String(t))
      ]));
    const ends = lineEnds(state.w, state.b, box);
    lineG.replaceChildren(...(ends ? [s('line', { class: 'nnpt__boundary', x1: sx(ends[0][0]), y1: sy(ends[0][1]), x2: sx(ends[1][0]), y2: sy(ends[1][1]) })] : []));
    const wrong = points.filter((p) => p.label * score(state, p) <= 0).length;
    pointsG.replaceChildren(...points.map((p, i) => {
      const bad = state.updates > 0 && p.label * score(state, p) <= 0;
      const cls = `nnpt__pt nnpt__pt--${p.label > 0 ? 'pos' : 'neg'}${bad ? ' nnpt__pt--wrong' : ''}${state.last && state.last.index === i ? ' nnpt__pt--last' : ''}`;
      return p.label > 0
        ? s('circle', { class: cls, cx: sx(p.x), cy: sy(p.y), r: 6 })
        : s('rect', { class: cls, x: sx(p.x) - 5.5, y: sy(p.y) - 5.5, width: 11, height: 11 });
    }));
    const k = info();
    cells[0].value.textContent = String(state.updates);
    cells[1].value.textContent = String(state.epochs);
    cells[2].value.textContent = state.updates === 0 ? '—' : `${wrong} of ${n}`;
    cells[3].value.textContent = `(${f(state.w[0], 1)}, ${f(state.w[1], 1)}), b ${f(state.b, 1)}`;
    cells[4].value.textContent = k.bound == null ? T.noBound : `${f(k.bound, 1)}`;
    cells[5].value.textContent = k.bound == null ? '—' : `R ${f(k.R, 2)}, γ ${f(k.gamma, 3)}`;
    svg.setAttribute('aria-label', T.svgLabel(T.sets[name], state.updates, wrong));
    setButtons.forEach((b) => b.node.setAttribute('aria-pressed', String(b.key === name)));
    orderButtons.forEach((b) => b.node.setAttribute('aria-pressed', String((b.key === 'listed') === (shuffleSeed === 0))));
    nextButton.disabled = state.converged;
    passButton.disabled = state.converged;
    endButton.disabled = state.converged;
    if (message) status.textContent = message;
    else if (state.converged) status.textContent = T.done(state.updates, k.bound == null ? null : f(k.bound, 1));
    else if (state.last) {
      const p = points[state.last.index];
      status.textContent = T.mistake(state.updates, `(${f(p.x, 1)}, ${f(p.y, 1)})`, p.label > 0 ? '+1' : '−1', signed(state.last.before * p.label));
    }
    else status.textContent = T.fresh(n);
    if (state.updates >= CAP && !state.converged) status.textContent = T.capped(CAP, k.bound == null);
    orderLine.textContent = spread == null ? '' : spread.capped === 100 ? T.ordersNone(CAP) : T.orders(spread.min, spread.median, spread.max, spread.capped, k.bound == null ? null : f(k.bound, 1));
  }

  reset();
}
