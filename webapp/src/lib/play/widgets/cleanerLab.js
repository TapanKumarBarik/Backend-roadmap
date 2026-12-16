import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { CHECKS, SWITCHES, aloneFails, evidence, passedCount, results } from '../ml/capstone.js';

export const SHEET = 'ml';
const T = PLAY_ML.cleaner;

/** The reference cleaner of the capstone with seven decisions that can be put back one by one: which of the checker's eight checks fail, from the measured runs. */
export function mount(body) {
  const on = new Set();

  const toggles = SWITCHES.map((name) => {
    const btn = h('button', { class: 'ui-btn ui-btn--sm mlcl__toggle', type: 'button', 'aria-pressed': 'false', onClick: () => { if (on.has(name)) on.delete(name); else on.add(name); render(); } }, T.switches[name]);
    return { name, btn };
  });
  const resetButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { on.clear(); render(); } }, T.reset);
  const allButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { SWITCHES.forEach((n) => on.add(n)); render(); } }, T.all);
  const score = h('b', { class: 'mlcl__score' });
  const list = h('ol', { class: 'mlcl__checks' });
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const help = h('ul', { class: 'mlcl__help' });

  body.replaceChildren(
    h('p', { class: 'mlgd__hint' }, T.intro),
    h('div', { class: 'mlcl__switches' }, ...toggles.map((t) => t.btn)),
    h('div', { class: 'lec-controls' }, allButton, resetButton),
    help,
    h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.total), score),
    list,
    status);

  function render() {
    const res = results(on);
    const passed = passedCount(on);
    for (const t of toggles) t.btn.setAttribute('aria-pressed', String(on.has(t.name)));
    score.textContent = `${passed} of ${CHECKS.length}`;
    score.className = `mlcl__score ${passed === CHECKS.length ? 'mlcl__score--ok' : ''}`;
    list.replaceChildren(...res.map((r, k) => {
      const ev = r.ok ? null : evidence(on, k);
      return h('li', { class: `mlcl__check ${r.ok ? 'mlcl__check--ok' : 'mlcl__check--bad'}` },
        h('span', { class: 'mlcl__pill' }, r.ok ? T.pass : T.fail),
        h('span', { class: 'mlcl__title' }, r.title),
        ev ? h('span', { class: 'mlcl__evidence' }, T.evidence(T.switches[ev.switch], ev.text)) : null);
    }));
    const picked = SWITCHES.filter((n) => on.has(n));
    help.replaceChildren(...(picked.length ? picked.map((n) => h('li', {}, h('b', {}, `${T.switches[n]}: `), T.explain[n])) : [h('li', {}, T.none)]));
    status.textContent = picked.length === 0
      ? T.statusNone
      : T.status(picked.length, passed, CHECKS.length, picked.map((n) => aloneFails(n).length));
  }

  render();
}
