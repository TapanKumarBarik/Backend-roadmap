import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { BMI, PROGRESS } from '../ml/diabetesData.js';
import { MECHANISMS, METHODS, N, SHARES, TRUTH, draw, evaluate, handle } from '../ml/missing.js';

export const SHEET = 'ml';
const T = PLAY_ML.missing;
const W = 640;
const H = 280;
const PAD = { l: 46, r: 14, t: 12, b: 36 };
const X = [15, 45];
const Y = [0, 360];
const px = (v) => PAD.l + ((v - X[0]) / (X[1] - X[0])) * (W - PAD.l - PAD.r);
const py = (v) => H - PAD.b - ((v - Y[0]) / (Y[1] - Y[0])) * (H - PAD.t - PAD.b);
const f = (x, d = 2) => x.toFixed(d);
const signed = (x, d = 2) => (x >= 0 ? '+' : '\u2212') + Math.abs(x).toFixed(d);

/** Blank part of the real bmi column in three ways and handle the blanks in four: the dots show what the analysis sees, the table what it concludes. */
export function mount(body) {
  const state = { mechanism: 'high', share: 0.2, method: 'mean', seed: 1 };

  const button = (label, onClick, cls = 'ui-btn ui-btn--sm') => h('button', { class: cls, type: 'button', onClick }, label);
  const seg = (name, keys, labelOf, key) => {
    const buttons = keys.map((k) => button(labelOf(k), () => { state[key] = k; render(); }));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const segs = [
    seg(T.mechanism, MECHANISMS, (k) => T.mechanisms[k], 'mechanism'),
    seg(T.share, SHARES, (k) => `${Math.round(k * 100)}%`, 'share'),
    seg(T.method, METHODS, (k) => T.methods[k], 'method'),
  ];
  const again = button(T.again, () => { state.seed += 1; render(); });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlmiss__svg', role: 'img', 'aria-label': T.label });
  const tableBody = h('tbody');
  const table = h('table', { class: 'mlsum__table' }, h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, ...segs.map((x) => x.node), h('div', { class: 'lec-field' }, h('span', {}, '\u00a0'), again)),
    svg,
    h('div', { class: 'mlbc__tablewrap' }, table),
    status);

  function render() {
    const blank = draw(state.seed, state.mechanism, state.share);
    const col = handle(state.method, blank);
    const result = evaluate(state.method, blank);
    const gone = blank.filter(Boolean).length;
    const blankMean = BMI.filter((_, i) => blank[i]).reduce((a, b) => a + b, 0) / Math.max(1, gone);

    svg.replaceChildren();
    for (const v of [20, 30, 40]) {
      svg.append(s('line', { class: 'mlmiss__grid', x1: px(v), x2: px(v), y1: PAD.t, y2: H - PAD.b }), s('text', { class: 'mlmiss__tick', x: px(v), y: H - PAD.b + 16, 'text-anchor': 'middle' }, String(v)));
    }
    for (const v of [0, 100, 200, 300]) {
      svg.append(s('line', { class: 'mlmiss__grid', x1: PAD.l, x2: W - PAD.r, y1: py(v), y2: py(v) }), s('text', { class: 'mlmiss__tick', x: PAD.l - 6, y: py(v) + 4, 'text-anchor': 'end' }, String(v)));
    }
    svg.append(s('text', { class: 'mlmiss__axis', x: (PAD.l + W - PAD.r) / 2, y: H - 4, 'text-anchor': 'middle' }, T.xAxis), s('text', { class: 'mlmiss__axis', x: 12, y: PAD.t + 8 }, T.yAxis));
    for (let i = 0; i < N; i++) {
      if (!blank[i]) {
        svg.append(s('circle', { class: 'mlmiss__seen', cx: px(BMI[i]), cy: py(PROGRESS[i]), r: 3.4 }));
      } else if (col[i] === null) {
        svg.append(s('circle', { class: 'mlmiss__gone', cx: px(BMI[i]), cy: py(PROGRESS[i]), r: 3.6 }));
      }
    }
    for (let i = 0; i < N; i++) if (blank[i] && col[i] !== null) svg.append(s('circle', { class: 'mlmiss__filled', cx: px(col[i]), cy: py(PROGRESS[i]), r: 3.4 }));
    svg.setAttribute('aria-label', T.summarySvg(gone, N, state.method));
    svg.append(s('text', { class: 'mlmiss__note', x: W - PAD.r - 4, y: PAD.t + 14, 'text-anchor': 'end' }, T.legend(state.method)));

    const rows = [
      [T.rows.mean, f(TRUTH.mean), f(result.mean), signed(result.mean - TRUTH.mean)],
      [T.rows.sd, f(TRUTH.sd), f(result.sd), signed(result.sd - TRUTH.sd)],
      [T.rows.corr, f(TRUTH.corr, 3), f(result.corr, 3), signed(result.corr - TRUTH.corr, 3)],
      [T.rows.kept, String(N), String(result.kept), signed(result.kept - N, 0)],
    ];
    tableBody.replaceChildren(...rows.map((r) => h('tr', {}, ...r.map((c, j) => h(j === 0 ? 'th' : 'td', j === 0 ? { scope: 'row' } : {}, c)))));
    for (const sg of segs) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(String(sg.keys[i]) === String(state[sg.key]))));
    status.textContent = T.summary(gone, N, f(blankMean), f((BMI.reduce((a, b) => a + b, 0) - blankMean * gone) / (N - gone)), state.mechanism);
  }

  render();
}
