import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { COSTS, N, NEG, PER, POS, SHARES, atShare, cheapest, cost, histogram } from '../ml/thresholdMetrics.js';

export const SHEET = 'ml';
const T = PLAY_ML.baserate;

const W = 520;
const H = 230;
const X0 = 46;
const X1 = 510;
const Y0 = 190;
const Y1 = 22;
const BINS = 20;
const HIST = histogram(BINS);
const px = (v) => X0 + v * (X1 - X0);
const pct = (x) => `${(x * 100).toFixed(x < 0.01 ? 1 : 1)}%`;
const f3 = (x) => x.toFixed(3);
const int = (x) => Math.round(x).toLocaleString('en-US');

/** Move a threshold over the cross-validated scores of 569 real tumours, change how rare the malignant ones are, and read the counts, the metrics and the cost. */
export function mount(body) {
  const state = { threshold: 50, share: 0, miss: 0 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labelOf, key) => {
    const buttons = keys.map((k, i) => button(labelOf(k, i), () => { state[key] = i; render(); }));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const shareSeg = seg(T.share, SHARES, (v, i) => (i === 0 ? T.actual : pct(v)), 'share');
  const missSeg = seg(T.miss, COSTS, (v) => `${v}`, 'miss');
  const value = h('b');
  const input = h('input', { type: 'range', min: 1, max: 99, step: 1, value: state.threshold, 'aria-label': T.threshold, onInput: () => { state.threshold = +input.value; render(); } });
  const control = h('div', { class: 'mlgd__eta mlbr__control' }, h('label', {}, h('span', {}, T.threshold, ' ', value), input));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlbr__svg', role: 'img', 'aria-label': T.label });
  const matrixBody = h('tbody');
  const matrix = h('table', { class: 'mlsum__table mlbr__matrix' }, h('thead', {}, h('tr', {}, ...T.matrixHead.map((c) => h('th', { scope: 'col' }, c)))), matrixBody);
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlbr__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-controls' }, shareSeg.node, missSeg.node), control, h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend),
    h('div', { class: 'mlbc__tablewrap' }, matrix), grid, status);

  const text = (x, y, t, anchor = 'middle') => s('text', { class: 'mlbr__label', x, y, 'text-anchor': anchor }, t);

  function render() {
    for (const sg of [shareSeg, missSeg]) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === state[sg.key])));
    const t = state.threshold / 100;
    const share = SHARES[state.share];
    const miss = COSTS[state.miss];
    value.textContent = t.toFixed(2);
    input.setAttribute('aria-valuetext', `threshold ${t.toFixed(2)}`);
    const a = atShare(t, share);
    const best = cheapest(share, miss);

    const negH = HIST.neg.map((n) => (n / NEG) * (1 - share) * PER);
    const posH = HIST.pos.map((n) => (n / POS) * share * PER);
    const top = Math.max(...negH, ...posH);
    const py = (v) => Y0 - (v / top) * (Y0 - Y1);
    svg.replaceChildren(s('line', { class: 'mlbr__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }));
    const slot = (X1 - X0) / BINS;
    for (let b = 0; b < BINS; b++) {
      const x = X0 + b * slot;
      svg.append(s('rect', { class: 'mlbr__neg', x: x + 1, width: slot / 2 - 1, y: py(negH[b]), height: Math.max(0, Y0 - py(negH[b])) }),
        s('rect', { class: 'mlbr__pos', x: x + slot / 2, width: slot / 2 - 1, y: py(posH[b]), height: Math.max(0, Y0 - py(posH[b])) }));
    }
    for (const v of [0, 0.25, 0.5, 0.75, 1]) svg.append(text(px(v), Y0 + 16, v.toFixed(2), v === 1 ? 'end' : 'middle'));
    svg.append(text(X0 - 6, Y1 + 4, int(top), 'end'), text(X0 - 6, Y0 + 4, '0', 'end'), text((X0 + X1) / 2, H - 4, T.xAxis));
    svg.append(s('line', { class: 'mlbr__cut', x1: px(t), x2: px(t), y1: Y1 - 8, y2: Y0 }), s('line', { class: 'mlbr__best', x1: px(best.threshold), x2: px(best.threshold), y1: Y0 - 8, y2: Y0 }));
    svg.append(text(px(t) + (t > 0.7 ? -4 : 4), Y1 - 10, T.callRight, t > 0.7 ? 'end' : 'start'));

    const rows = [[T.calledMal, int(a.tp), int(a.fp)], [T.calledBen, int(a.fn), int(a.tn)]];
    matrixBody.replaceChildren(...rows.map((r) => h('tr', {}, ...r.map((c, j) => h(j === 0 ? 'th' : 'td', j === 0 ? { scope: 'row' } : {}, c)))));
    const vals = [f3(a.precision), f3(a.recall), f3(a.f1), int(cost(t, share, miss))];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    status.textContent = T.summary(int(PER), pct(share), t.toFixed(2), best.threshold.toFixed(2), int(best.cost), int(N));
  }

  render();
}
