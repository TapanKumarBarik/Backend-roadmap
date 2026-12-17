import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { TUMOUR, backward, descend, forward, loss, numeric, relativeError, verdict } from '../ml/m2ChainRule.js';

export const SHEET = 'ml';
const T = PLAY_ML.m2chain;

const W = 520;
const H = 220;
const X0 = 46;
const X1 = 508;
const Y0 = 186;
const Y1 = 16;
const LO = -3;
const HI = 3;
const px = (w) => X0 + ((w - LO) / (HI - LO)) * (X1 - X0);

const num = (x, d = 4) => {
  if (!Number.isFinite(x)) return '∞';
  const a = Math.abs(x);
  const t = a !== 0 && (a < 1e-3 || a >= 1e5) ? x.toExponential(2) : x.toFixed(d);
  return t.replace('-', '−');
};

/** One tumour, one sigmoid unit: move the weights, read every node's value and slope, compare the chain rule with finite differences, plant the sign bug. */
export function mount(body) {
  const state = { w1: 0.5, w2: -0.3, b: 0.1, bug: false, walked: null };

  const slider = (key, label, lo, hi) => {
    const value = h('b');
    const input = h('input', { type: 'range', min: lo, max: hi, step: 0.05, value: state[key], 'aria-label': label, onInput: () => { state[key] = +input.value; state.walked = null; render(); } });
    return { value, input, key, label, node: h('label', {}, h('span', {}, label, ' ', value), input) };
  };
  const sliders = [slider('w1', T.w1, -3, 3), slider('w2', T.w2, -3, 3), slider('b', T.b, -3, 3)];
  const bug = h('input', { type: 'checkbox', 'aria-label': T.bug, onChange: () => { state.bug = bug.checked; state.walked = null; render(); } });
  const walk = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.walked = descend(state.w1, state.w2, state.b, 10, 0.5, state.bug); render(); } }, T.walk);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlcr__svg', role: 'img', 'aria-label': T.label });
  const nodeBody = h('tbody');
  const paramBody = h('tbody');
  const table = (head, tb) => h('div', { class: 'mlbc__tablewrap' }, h('table', { class: 'mlsum__table' }, h('thead', {}, h('tr', {}, ...head.map((c) => h('th', { scope: 'col' }, c)))), tb));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const walkOut = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(
    h('div', { class: 'mlgd__eta mlcr__sliders' }, ...sliders.map((x) => x.node)),
    h('div', { class: 'lec-controls' }, h('label', { class: 'mlcr__bug' }, bug, ' ', T.bug), walk),
    h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend),
    table(T.nodeHead, nodeBody), table(T.paramHead, paramBody), status, walkOut);

  const text = (x, y, t, anchor = 'middle') => s('text', { class: 'mlcr__label', x, y, 'text-anchor': anchor }, t);

  function render() {
    for (const sl of sliders) {
      sl.value.textContent = num(state[sl.key], 2);
      sl.input.setAttribute('aria-valuetext', `${sl.label} ${num(state[sl.key], 2)}`);
    }
    const { w1, w2, b } = state;
    const f = forward(w1, w2, b);
    const g = backward(w1, w2, b, state.bug);
    const analytic = [g.w1, g.w2, g.b];
    const numerical = numeric(w1, w2, b);
    const err = relativeError(analytic, numerical);

    // the loss as a function of w1 alone, with the line the chosen gradient claims is tangent
    const pts = [];
    let top = 0;
    for (let i = 0; i <= 120; i++) {
      const w = LO + ((HI - LO) * i) / 120;
      const l = loss(w, w2, b);
      pts.push([w, l]);
      top = Math.max(top, l);
    }
    top = Math.min(top, 8);
    const py = (l) => Y0 - (Math.min(l, top) / top) * (Y0 - Y1);
    svg.replaceChildren(s('line', { class: 'mlcr__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }),
      s('polyline', { class: 'mlcr__curve', points: pts.map(([w, l]) => `${px(w).toFixed(1)},${py(l).toFixed(1)}`).join(' ') }));
    const span = 0.9;
    const tangent = (slope, cls) => svg.append(s('line', { class: cls, x1: px(w1 - span), x2: px(w1 + span), y1: py(f.loss - slope * span), y2: py(f.loss + slope * span) }));
    tangent(numerical[0], 'mlcr__true');
    if (state.bug) tangent(g.w1, 'mlcr__bad');
    svg.append(s('circle', { class: 'mlcr__dot', cx: px(w1), cy: py(f.loss), r: 5 }));
    for (const v of [-3, -2, -1, 0, 1, 2, 3]) svg.append(text(px(v), Y0 + 16, String(v).replace('-', '−')));
    svg.append(text((X0 + X1) / 2, H - 2, T.xAxis));

    const rows = [[T.rowZ, num(f.z), num(g.z)], [T.rowP, num(f.p), num(g.p)], [T.rowL, num(f.loss), '1']];
    nodeBody.replaceChildren(...rows.map((r) => h('tr', {}, ...r.map((c, j) => h(j === 0 ? 'th' : 'td', j === 0 ? { scope: 'row' } : {}, c)))));
    const names = T.paramNames;
    paramBody.replaceChildren(...analytic.map((a, i) => h('tr', {}, h('th', { scope: 'row' }, names[i]), h('td', {}, num(a)), h('td', {}, num(numerical[i])))));
    const v = verdict(err);
    status.textContent = T.summary(num(TUMOUR.x1, 2), num(TUMOUR.x2, 2), num(err, 2), T.verdicts[v]);

    walkOut.textContent = state.walked ? T.walked(num(f.loss), num(state.walked.loss)) : '';
  }

  render();
}
