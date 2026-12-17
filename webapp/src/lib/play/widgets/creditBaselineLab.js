import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { APPROVE_ALL, CHECKS, REFUSE_ALL, SWITCHES, aloneFails, passedCount, reference, run } from '../ml/m3CreditBaseline.js';

export const SHEET = 'ml';
const T = PLAY_ML.m3credit;

const W = 520;
const H = 190;
const X0 = 172;
const X1 = 496;
const MAX = 1.6; // the bars show a mean cost from 0 to 1.6 per applicant
const px = (v) => X0 + (Math.min(MAX, v) / MAX) * (X1 - X0);

/** The credit baseline with six mistakes that can be put back, for logistic regression or an RBF SVM: which of eight checks fail, and what the cost, accuracy and recall were, from the measured runs. */
export function mount(body) {
  const on = new Set();
  let model = 'lr';

  const modelButtons = ['lr', 'svm'].map((m) => ({ m, btn: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', 'aria-pressed': 'false', onClick: () => { model = m; render(); } }, T.models[m]) }));
  const toggles = SWITCHES.map((name) => ({ name, btn: h('button', { class: 'ui-btn ui-btn--sm mlcl__toggle', type: 'button', 'aria-pressed': 'false', onClick: () => { if (on.has(name)) on.delete(name); else on.add(name); render(); } }, T.switches[name]) }));
  const allButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { SWITCHES.forEach((n) => on.add(n)); render(); } }, T.all);
  const resetButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { on.clear(); render(); } }, T.reset);
  const score = h('b', { class: 'mlcl__score' });
  const costCell = h('b', { class: 'mlcl__score' });
  const accCell = h('b', { class: 'mlcl__score' });
  const recCell = h('b', { class: 'mlcl__score' });
  const list = h('ol', { class: 'mlcl__checks' });
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const help = h('ul', { class: 'mlcl__help' });
  const svg = s('svg', { class: 'mloc__svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T.label });

  body.replaceChildren(
    h('p', { class: 'mlgd__hint' }, T.intro),
    h('div', { class: 'mlcl__switches' }, ...modelButtons.map((t) => t.btn)),
    h('div', { class: 'mlcl__switches' }, ...toggles.map((t) => t.btn)),
    h('div', { class: 'lec-controls' }, allButton, resetButton),
    help,
    h('div', { class: 'mloc__cells' },
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.total), score),
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.cost), costCell),
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.acc), accCell),
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.recall), recCell)),
    svg,
    h('p', { class: 'mlgd__hint' }, T.legend),
    list,
    status);

  function chart(r, ref) {
    const bars = [
      [T.bars.ref, ref.cost, 'm3cb__bar'],
      [T.bars.you, r.cost, 'm3cb__bar m3cb__bar--you'],
      [T.bars.refuse, REFUSE_ALL, 'm3cb__bar m3cb__bar--none'],
      [T.bars.approve, APPROVE_ALL, 'm3cb__bar m3cb__bar--none']
    ];
    const nodes = [s('line', { class: 'mloc__axis', x1: X0, y1: 8, x2: X0, y2: H - 28 })];
    bars.forEach(([label, v, cls], k) => {
      const y = 14 + k * 38;
      nodes.push(s('text', { class: 'm3cb__label', x: X0 - 8, y: y + 16, 'text-anchor': 'end' }, label));
      nodes.push(s('rect', { class: cls, x: X0, y, width: Math.max(1, px(v) - X0), height: 24 }));
      nodes.push(s('text', { class: 'm3cb__value', x: Math.min(px(v) + 6, X1 - 30), y: y + 16, 'text-anchor': 'start' }, v.toFixed(3)));
    });
    [0, 0.4, 0.8, 1.2, 1.6].forEach((t) => nodes.push(s('text', { class: 'mloc__tick', x: px(t), y: H - 10, 'text-anchor': 'middle' }, String(t))));
    svg.replaceChildren(...nodes);
  }

  function render() {
    const r = run(model, on);
    const ref = reference(model);
    const passed = passedCount(model, on);
    for (const t of modelButtons) t.btn.setAttribute('aria-pressed', String(t.m === model));
    for (const t of toggles) t.btn.setAttribute('aria-pressed', String(on.has(t.name)));
    score.textContent = `${passed} of ${CHECKS.length}`;
    score.className = `mlcl__score ${passed === CHECKS.length ? 'mlcl__score--ok' : ''}`;
    costCell.textContent = r.cost.toFixed(3);
    accCell.textContent = r.acc.toFixed(3);
    recCell.textContent = r.recall.toFixed(3);
    chart(r, ref);
    list.replaceChildren(...CHECKS.map((title, k) => {
      const bad = r.fails[k];
      const first = SWITCHES.find((n) => on.has(n) && aloneFails(model, n).includes(k));
      return h('li', { class: `mlcl__check ${bad ? 'mlcl__check--bad' : 'mlcl__check--ok'}` },
        h('span', { class: 'mlcl__pill' }, bad ? T.fail : T.pass),
        h('span', { class: 'mlcl__title' }, title),
        bad ? h('span', { class: 'mlcl__evidence' }, T.evidence[k](r, ref, first ? T.switches[first] : T.together)) : null);
    }));
    const picked = SWITCHES.filter((n) => on.has(n));
    help.replaceChildren(...(picked.length ? picked.map((n) => h('li', {}, h('b', {}, `${T.switches[n]}: `), T.explain[n])) : [h('li', {}, T.none)]));
    status.textContent = picked.length === 0
      ? T.statusNone(T.models[model], ref.cost, ref.acc)
      : T.status(picked.length, passed, CHECKS.length, r.cost, ref.cost, r.acc, ref.acc);
  }

  render();
}
