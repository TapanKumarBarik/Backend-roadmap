import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { HIGH, LOW, accuracy, benignShare, bestThreshold, histogram, mistakes, split } from '../ml/threshold.js';

export const SHEET = 'ml';
const T = PLAY_ML.threshold;

const W = 520;
const H = 336;
const X0 = 52;
const X1 = 508;
const HIST_TOP = 34;
const HIST_BASE = 128;
const CURVE_TOP = 196;
const CURVE_BASE = 290;
const ACC_LOW = 0.35;
const px = (r) => X0 + ((r - LOW) / (HIGH - LOW)) * (X1 - X0);
const pyAcc = (a) => CURVE_BASE - ((a - ACC_LOW) / (1 - ACC_LOW)) * (CURVE_BASE - CURVE_TOP);
const f3 = (x) => x.toFixed(3);

/** One rule, "malignant if the mean radius is above t", on 569 real breast-cancer samples: set t from the training samples or by peeking at the unseen ones, and compare the two scores. */
export function mount(body) {
  const state = { seed: 0, pick: 'train', t: null };
  const cache = new Map();
  const part = (seed) => {
    if (!cache.has(seed)) {
      const { train, test } = split(seed);
      const curve = { train: [], test: [] };
      for (let t = LOW; t <= HIGH + 1e-9; t += 0.05) {
        curve.train.push([t, accuracy(t, train.radius, train.label)]);
        curve.test.push([t, accuracy(t, test.radius, test.label)]);
      }
      cache.set(seed, { train, test, curve, tTrain: bestThreshold(train.radius, train.label), tTest: bestThreshold(test.radius, test.label), bins: histogram(train.radius, train.label) });
    }
    return cache.get(seed);
  };
  state.t = part(0).tTrain;

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const value = h('b');
  const input = h('input', { type: 'range', min: LOW, max: HIGH, step: 0.05, value: state.t.toFixed(2), 'aria-label': T.threshold, onInput: () => { state.t = +input.value; state.pick = null; render(); } });
  const slider = h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.threshold, ' ', value), input));
  const pickButtons = [['train', T.learnTrain], ['test', T.learnTest]].map(([key, label]) => ({ key, node: button(label, () => { state.pick = key; const p = part(state.seed); state.t = key === 'train' ? p.tTrain : p.tTest; render(); }) }));
  const pickField = h('div', { class: 'lec-field' }, h('span', {}, T.pick), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.pick }, ...pickButtons.map((b) => b.node)));
  const again = button(T.again, () => { state.seed = Math.max(1, state.seed + 1); const p = part(state.seed); state.t = state.pick === 'test' ? p.tTest : p.tTrain; render(); });
  const lesson = button(T.lesson, () => { state.seed = 0; const p = part(0); state.t = state.pick === 'test' ? p.tTest : p.tTrain; render(); });
  const splitField = h('div', { class: 'lec-field' }, h('span', {}, T.splitName), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.splitName }, again, lesson));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlth__svg', role: 'img' });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlca__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const compare = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(slider, h('div', { class: 'lec-controls' }, pickField, splitField), h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status, compare);

  const label = (x, y, text, anchor = 'start') => s('text', { class: 'mlth__label', x, y, 'text-anchor': anchor }, text);

  function render() {
    const p = part(state.seed);
    const t = state.t;
    value.textContent = t.toFixed(2);
    input.value = t.toFixed(2);
    input.setAttribute('aria-valuetext', `t = ${t.toFixed(2)}`);
    pickButtons.forEach((b) => b.node.setAttribute('aria-pressed', String(state.pick === b.key)));
    again.setAttribute('aria-pressed', String(state.seed !== 0));
    lesson.setAttribute('aria-pressed', String(state.seed === 0));

    const accTrain = accuracy(t, p.train.radius, p.train.label);
    const accTest = accuracy(t, p.test.radius, p.test.label);
    const base = benignShare(p.test.label);
    svg.setAttribute('aria-label', T.summarySvg(t.toFixed(2), f3(accTrain), f3(accTest)));
    svg.replaceChildren();

    // the histogram of the training samples
    const top = Math.max(...p.bins.flat());
    const py = (n) => HIST_BASE - (n / top) * (HIST_BASE - HIST_TOP);
    svg.append(s('line', { class: 'mlth__axis', x1: X0, x2: X1, y1: HIST_BASE, y2: HIST_BASE }), label(X0 - 6, HIST_TOP + 4, String(top), 'end'), label(X0 - 6, HIST_BASE + 4, '0', 'end'),
      label(X0 + 6, 12, T.histTitle(p.train.radius.length)));
    const unit = (X1 - X0) / (HIGH - LOW);
    p.bins.forEach(([mal, ben], k) => {
      const x = px(LOW + k);
      svg.append(s('rect', { class: 'mlth__mal', x: x + 1, width: unit / 2 - 1, y: py(mal), height: Math.max(0, HIST_BASE - py(mal)) }),
        s('rect', { class: 'mlth__ben', x: x + unit / 2, width: unit / 2 - 1, y: py(ben), height: Math.max(0, HIST_BASE - py(ben)) }));
    });
    svg.append(s('rect', { class: 'mlth__mal mlth__key', x: 380, y: 10, width: 10, height: 10 }), label(394, 19, T.malignant), s('rect', { class: 'mlth__ben mlth__key', x: 380, y: 24, width: 10, height: 10 }), label(394, 33, T.benign));

    // the accuracy of every threshold
    svg.append(label(X0 + 6, CURVE_TOP - 18, T.curveTitle));
    for (const a of [0.4, 0.6, 0.8, 1]) svg.append(s('line', { class: 'mlth__grid', x1: X0, x2: X1, y1: pyAcc(a), y2: pyAcc(a) }), label(X0 - 6, pyAcc(a) + 4, a.toFixed(1), 'end'));
    svg.append(s('line', { class: 'mlth__axis', x1: X0, x2: X1, y1: CURVE_BASE, y2: CURVE_BASE }));
    for (const r of [10, 15, 20, 25]) svg.append(label(px(r), CURVE_BASE + 16, String(r), 'middle'));
    svg.append(label(X1, CURVE_BASE + 32, T.xAxis, 'end'));
    svg.append(s('line', { class: 'mlth__base', x1: X0, x2: X1, y1: pyAcc(base), y2: pyAcc(base) }), label(X1 - 4, pyAcc(base) + 16, T.baseLabel(f3(base)), 'end'));
    for (const [key, cls] of [['train', 'mlth__tr'], ['test', 'mlth__te']]) {
      svg.append(s('polyline', { class: cls, points: p.curve[key].map(([r, a]) => `${px(r).toFixed(1)},${pyAcc(a).toFixed(1)}`).join(' ') }));
    }
    svg.append(s('line', { class: 'mlth__tr mlth__keyline', x1: X0 + 12, x2: X0 + 38, y1: CURVE_TOP - 4 + 4, y2: CURVE_TOP - 4 + 4 }), label(X0 + 44, CURVE_TOP + 4, T.onTrain),
      s('line', { class: 'mlth__te mlth__keyline', x1: X0 + 12, x2: X0 + 38, y1: CURVE_TOP + 14, y2: CURVE_TOP + 14 }), label(X0 + 44, CURVE_TOP + 18, T.onTest));
    svg.append(s('line', { class: 'mlth__line', x1: px(t), x2: px(t), y1: HIST_TOP, y2: CURVE_BASE }),
      s('circle', { class: 'mlth__dot mlth__dot--tr', cx: px(t), cy: pyAcc(accTrain), r: 4 }), s('circle', { class: 'mlth__dot mlth__dot--te', cx: px(t), cy: pyAcc(accTest), r: 4 }));

    const wrong = mistakes(t, p.train.radius, p.train.label);
    const vals = [`${wrong} of ${p.train.radius.length}`, f3(accTrain), f3(accTest), f3(base)];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    status.textContent = T.status(t.toFixed(2), f3(accTrain), f3(accTest), f3(base));
    const accA = accuracy(p.tTrain, p.train.radius, p.train.label);
    const unseenA = accuracy(p.tTrain, p.test.radius, p.test.label);
    const unseenB = accuracy(p.tTest, p.test.radius, p.test.label);
    compare.textContent = T.compare(p.tTrain.toFixed(2), f3(accA), f3(unseenA), p.tTest.toFixed(2), f3(unseenB), ((unseenB - unseenA) * 100).toFixed(1), state.seed);
  }

  render();
}
