import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { CHECKS, SWITCHES, aloneFails, evidence, failing, outcome, passedCount } from '../ml/baseline.js';

export const SHEET = 'ml';
const T = PLAY_ML.baseline;
const num = (x) => Math.round(x).toLocaleString('en-US');

/** The reference baseline pipeline of the capstone with six decisions that can be put back one by one: the checker's verdict and what the pipeline reported and cost, from the measured runs. */
export function mount(body) {
  const on = new Set();

  const toggles = SWITCHES.map((name) => {
    const btn = h('button', { class: 'ui-btn ui-btn--sm mlcl__toggle', type: 'button', 'aria-pressed': 'false', onClick: () => { if (on.has(name)) on.delete(name); else on.add(name); render(); } }, T.switches[name]);
    return { name, btn };
  });
  const resetButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { on.clear(); render(); } }, T.reset);
  const allButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { SWITCHES.forEach((n) => on.add(n)); render(); } }, T.all);
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlbl__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const list = h('ol', { class: 'mlcl__checks' });
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const help = h('ul', { class: 'mlcl__help' });

  body.replaceChildren(
    h('p', { class: 'mlgd__hint' }, T.intro),
    h('div', { class: 'mlcl__switches' }, ...toggles.map((t) => t.btn)),
    h('div', { class: 'lec-controls' }, allButton, resetButton),
    help, grid, list, status);

  function render() {
    const o = outcome(on);
    const bad = new Set(failing(on));
    const passed = passedCount(on);
    for (const t of toggles) t.btn.setAttribute('aria-pressed', String(on.has(t.name)));
    const vals = [`${passed} of ${CHECKS.length}`, o.reported.toFixed(3), o.future.toFixed(3), o.ece.toFixed(4), num(o.cost), num(o.cost50)];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    list.replaceChildren(...CHECKS.map((title, k) => {
      const ok = !bad.has(k);
      return h('li', { class: `mlcl__check ${ok ? 'mlcl__check--ok' : 'mlcl__check--bad'}` },
        h('span', { class: 'mlcl__pill' }, ok ? T.pass : T.fail),
        h('span', { class: 'mlcl__title' }, title),
        ok ? null : h('span', { class: 'mlcl__evidence' }, evidence(on, k)));
    }));
    const picked = SWITCHES.filter((n) => on.has(n));
    help.replaceChildren(...(picked.length ? picked.map((n) => h('li', {}, h('b', {}, `${T.switches[n]}: `), T.explain[n])) : [h('li', {}, T.none)]));
    status.textContent = T.status({
      count: picked.length, passed, total: CHECKS.length, reported: o.reported.toFixed(3), future: o.future.toFixed(3),
      cost: num(o.cost), cost50: num(o.cost50), nobody: num(o.nobody), threshold: o.threshold.toFixed(2),
      alone: picked.map((n) => aloneFails(n))
    });
  }

  render();
}
