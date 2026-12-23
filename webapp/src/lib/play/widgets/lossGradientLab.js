import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { KINDS, descend, loss, probability, slope } from '../ml/nnLossGradient.js';

export const SHEET = 'ml';
const T = PLAY_ML.nnloss;

const W = 520;
const H = 230;
const X0 = 44;
const X1 = 508;
const Y0 = 190;
const Y1 = 14;
const LO = -10;
const HI = 10;
const px = (z) => X0 + ((z - LO) / (HI - LO)) * (X1 - X0);
const py = (g) => Y0 - (Math.min(g, 1.05) / 1.05) * (Y0 - Y1);

const num = (x, d = 4) => {
  if (!Number.isFinite(x)) return '∞';
  const a = Math.abs(x);
  const t = a !== 0 && (a < 1e-3 || a >= 1e5) ? x.toExponential(2) : x.toFixed(d);
  return t.replace('-', '−');
};

/** One logit, three ways to score it: move z, read each loss and slope, and let each slope drive z for 50 steps. */
export function mount(body) {
  const state = { z: -6, eta: 0.5, path: null };

  const zValue = h('b');
  const zInput = h('input', { type: 'range', min: LO, max: HI, step: 0.1, value: state.z, 'aria-label': T.z, onInput: () => { state.z = +zInput.value; state.path = null; render(); } });
  const etaValue = h('b');
  const etaInput = h('input', { type: 'range', min: 0.05, max: 2, step: 0.05, value: state.eta, 'aria-label': T.eta, onInput: () => { state.eta = +etaInput.value; state.path = null; render(); } });
  const go = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.path = Object.fromEntries(KINDS.map((k) => [k, descend(k, state.z, state.eta, 50)])); render(); } }, T.go);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg nnlg__svg', role: 'img', 'aria-label': T.label });
  const tbody = h('tbody');
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const stepped = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(
    h('div', { class: 'mlgd__eta nnlg__sliders' }, h('label', {}, h('span', {}, T.z, ' ', zValue), zInput), h('label', {}, h('span', {}, T.eta, ' ', etaValue), etaInput)),
    h('div', { class: 'lec-controls' }, go),
    h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend),
    h('div', { class: 'mlbc__tablewrap' }, h('table', { class: 'mlsum__table' }, h('thead', {}, h('tr', {}, ...T.head.map((c) => h('th', { scope: 'col' }, c)))), tbody)),
    status, stepped);

  const text = (x, y, t, anchor = 'middle') => s('text', { class: 'nnlg__label', x, y, 'text-anchor': anchor }, t);

  function render() {
    const { z, eta } = state;
    zValue.textContent = num(z, 1);
    etaValue.textContent = num(eta, 2);
    zInput.setAttribute('aria-valuetext', `${T.z} ${num(z, 1)}`);
    etaInput.setAttribute('aria-valuetext', `${T.eta} ${num(eta, 2)}`);

    // |slope| as a function of z for each scoring, and a marker at the current z
    svg.replaceChildren(s('line', { class: 'mlcr__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }), s('line', { class: 'mlcr__axis', x1: X0, x2: X0, y1: Y1, y2: Y0 }));
    for (const g of [0, 0.5, 1]) svg.append(text(X0 - 6, py(g) + 4, String(g), 'end'));
    for (const v of [-10, -5, 0, 5, 10]) svg.append(text(px(v), Y0 + 16, String(v).replace('-', '−')));
    for (const kind of KINDS) {
      const pts = [];
      for (let i = 0; i <= 200; i++) {
        const zz = LO + ((HI - LO) * i) / 200;
        pts.push(`${px(zz).toFixed(1)},${py(Math.abs(slope(kind, zz))).toFixed(1)}`);
      }
      svg.append(s('polyline', { class: `nnlg__line nnlg__line--${kind}`, points: pts.join(' ') }));
    }
    svg.append(s('line', { class: 'nnlg__now', x1: px(z), x2: px(z), y1: Y1, y2: Y0 }));
    for (const kind of KINDS) svg.append(s('circle', { class: `nnlg__dot nnlg__dot--${kind}`, cx: px(z), cy: py(Math.abs(slope(kind, z))), r: 4.5 }));
    svg.append(text((X0 + X1) / 2, H - 2, T.xAxis));
    svg.append(text(X0 + 4, Y1 + 2, T.yAxis, 'start'));

    tbody.replaceChildren(...KINDS.map((kind) => h('tr', {},
      h('th', { scope: 'row' }, h('span', { class: `nnlg__swatch nnlg__swatch--${kind}`, 'aria-hidden': 'true' }), T.rows[kind]),
      h('td', {}, num(probability(kind, z))),
      h('td', {}, num(loss(kind, z))),
      h('td', {}, num(slope(kind, z))),
      h('td', {}, state.path ? num(state.path[kind][50]) : '–'))));

    const mse = Math.abs(slope('mse', z));
    const ce = Math.abs(slope('bce', z));
    status.textContent = T.summary(num(z, 1), num(slope('mse', z)), num(slope('bce', z)), mse === 0 ? null : num(ce / mse, 1));
    stepped.textContent = state.path ? T.stepped(num(eta, 2), num(z, 1), num(state.path.mse[50], 2), num(state.path.bce[50], 2), num(state.path.ce3[50], 2)) : '';
  }

  render();
}
