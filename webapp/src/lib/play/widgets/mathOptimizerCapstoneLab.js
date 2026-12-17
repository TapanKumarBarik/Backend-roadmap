import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { CHECKS, REF, SWITCHES, aloneFails, passedCount, run } from '../ml/m2OptimizerCapstone.js';

export const SHEET = 'ml';
const T = PLAY_ML.m2cap;

const W = 520;
const H = 230;
const X0 = 52;
const X1 = 508;
const Y0 = 190;
const Y1 = 12;
const LO = 0.02; // the chart shows the training loss from 0.02 to 10000 on a log scale
const HI = 10000;
const TICKS = [0.1, 1, 10, 100, 1000];

const px = (k, n) => X0 + (k / (n - 1)) * (X1 - X0);
const py = (loss) => {
  const f = (Math.log10(Math.min(HI, Math.max(LO, loss))) - Math.log10(LO)) / (Math.log10(HI) - Math.log10(LO));
  return Y0 - f * (Y0 - Y1);
};
const path = (curve) => curve.map((v, k) => `${k ? 'L' : 'M'}${px(k, curve.length).toFixed(1)} ${py(v).toFixed(1)}`).join('');
const fmt = (x) => (x >= 100 ? x.toFixed(0) : x >= 1 ? x.toPrecision(3) : x.toPrecision(3));

/** The reference optimiser with six mistakes that can be put back one by one: which of the checker's seven checks fail, and what the training loss did, from the measured runs. */
export function mount(body) {
  const on = new Set();

  const toggles = SWITCHES.map((name) => {
    const btn = h('button', { class: 'ui-btn ui-btn--sm mlcl__toggle', type: 'button', 'aria-pressed': 'false', onClick: () => { if (on.has(name)) on.delete(name); else on.add(name); render(); } }, T.switches[name]);
    return { name, btn };
  });
  const resetButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { on.clear(); render(); } }, T.reset);
  const allButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { SWITCHES.forEach((n) => on.add(n)); render(); } }, T.all);
  const score = h('b', { class: 'mlcl__score' });
  const accCell = h('b', { class: 'mlcl__score' });
  const lossCell = h('b', { class: 'mlcl__score' });
  const list = h('ol', { class: 'mlcl__checks' });
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const help = h('ul', { class: 'mlcl__help' });
  const svg = s('svg', { class: 'mloc__svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T.label });
  const legend = h('p', { class: 'mlgd__hint' }, T.legend);

  body.replaceChildren(
    h('p', { class: 'mlgd__hint' }, T.intro),
    h('div', { class: 'mlcl__switches' }, ...toggles.map((t) => t.btn)),
    h('div', { class: 'lec-controls' }, allButton, resetButton),
    help,
    h('div', { class: 'mloc__cells' },
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.total), score),
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.loss), lossCell),
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.acc), accCell)),
    svg,
    legend,
    list,
    status);

  function chart(r) {
    const nodes = [s('line', { class: 'mloc__axis', x1: X0, y1: Y0, x2: X1, y2: Y0 })];
    for (const t of TICKS) {
      nodes.push(s('line', { class: 'mloc__rule', x1: X0, y1: py(t), x2: X1, y2: py(t) }));
      nodes.push(s('text', { class: 'mloc__tick', x: X0 - 6, y: py(t) + 4, 'text-anchor': 'end' }, String(t)));
    }
    [0, 20, 40, 60].forEach((e) => nodes.push(s('text', { class: 'mloc__tick', x: px(e / 5, 13), y: Y0 + 18, 'text-anchor': 'middle' }, String(e))));
    nodes.push(s('text', { class: 'mloc__tick', x: (X0 + X1) / 2, y: H - 4, 'text-anchor': 'middle' }, T.xAxis));
    nodes.push(s('path', { class: 'mloc__line mloc__ref', d: path(run(new Set()).curve) }));
    if (on.size) nodes.push(s('path', { class: 'mloc__line mloc__you', d: path(r.curve) }));
    svg.replaceChildren(...nodes);
  }

  function render() {
    const r = run(on);
    const passed = passedCount(on);
    for (const t of toggles) t.btn.setAttribute('aria-pressed', String(on.has(t.name)));
    score.textContent = `${passed} of ${CHECKS.length}`;
    score.className = `mlcl__score ${passed === CHECKS.length ? 'mlcl__score--ok' : ''}`;
    lossCell.textContent = fmt(r.finalLoss);
    accCell.textContent = r.acc.toFixed(4);
    chart(r);
    list.replaceChildren(...CHECKS.map((title, k) => {
      const bad = r.fails[k];
      const first = SWITCHES.find((n) => on.has(n) && aloneFails(n).includes(k));
      return h('li', { class: `mlcl__check ${bad ? 'mlcl__check--bad' : 'mlcl__check--ok'}` },
        h('span', { class: 'mlcl__pill' }, bad ? T.fail : T.pass),
        h('span', { class: 'mlcl__title' }, title),
        bad ? h('span', { class: 'mlcl__evidence' }, T.evidence[k](r, first ? T.switches[first] : T.together)) : null);
    }));
    const picked = SWITCHES.filter((n) => on.has(n));
    help.replaceChildren(...(picked.length ? picked.map((n) => h('li', {}, h('b', {}, `${T.switches[n]}: `), T.explain[n])) : [h('li', {}, T.none)]));
    status.textContent = picked.length === 0
      ? T.statusNone(REF.loss, REF.acc)
      : T.status(picked.length, passed, CHECKS.length, picked.map((n) => aloneFails(n).length));
  }

  render();
}
