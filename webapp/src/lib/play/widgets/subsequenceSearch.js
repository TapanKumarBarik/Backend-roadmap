import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { createStepper } from '../stepper.js';
import { SEARCH_CASES, subsequenceSearch } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.search;

/** The search for a subsequence with a given sum, one call at a time, with and without the cuts that stop a branch early (lecture 26). */
export function mount(body) {
  let which = 0;
  /** @type {0 | 1 | 2} */
  let mode = 0;
  const start = () => subsequenceSearch(SEARCH_CASES[which].numbers, SEARCH_CASES[which].target, mode);
  let run = start();
  /** @type {HTMLElement[]} */
  let items = [];
  let verdictEl = h('p');
  let callsEl = h('b');
  let sumEl = h('b');
  const meter = (label, value) => h('p', { class: 'ar__meter' }, h('span', {}, label), value);

  const caseButtons = SEARCH_CASES.map((c, k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { which = k; change(); } }, T.caseName(c)));
  const modeButtons = T.modes.map((name, k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = /** @type {0 | 1 | 2} */ (k); change(); } }, name));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.cases), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.cases }, ...caseButtons)),
    h('div', { class: 'lec-field' }, h('span', {}, T.cuts), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.cuts }, ...modeButtons))));
  const mark = () => {
    caseButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === which)));
    modeButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === mode)));
  };

  function build(stage) {
    items = run.numbers.map((value) => h('span', { class: 'sc__item' }, h('b', {}, String(value)), h('small', {})));
    verdictEl = h('p', { class: 'ss__verdict' });
    callsEl = h('b', { class: 'ar__n' });
    sumEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'rs' },
      h('div', { class: 'sc__items' }, ...items),
      verdictEl,
      h('div', { class: 'ar__meters' }, meter(T.meters.calls, callsEl), meter(T.meters.sum, sumEl), meter(T.meters.whole, h('b', { class: 'ar__n' }, String(run.whole))))));
  }

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length, autoPlayMs: 700, build,
    render(i) {
      const step = run.steps[i];
      items.forEach((el, j) => {
        const decided = j < step.path.length;
        const state = decided ? step.path[j] : (step.kind === 'call' && step.verdict === 'go' && j === step.i ? 'now' : 'later');
        el.className = `sc__item is-${state}`;
        el.querySelector('small').textContent = T.state[state];
      });
      verdictEl.textContent = step.kind === 'call' ? T.verdicts[step.verdict] : '';
      verdictEl.className = `ss__verdict is-${step.kind === 'call' ? step.verdict : 'none'}`;
      callsEl.textContent = String(step.calls);
      sumEl.textContent = String(step.total);
    },
    caption(i) {
      const step = run.steps[i];
      if (step.kind === 'start') return T.start(run, T.modeText[mode]);
      if (step.kind === 'done') return T.done(run);
      if (step.verdict === 'found') return T.found(step, run.numbers.filter((_, j) => step.path[j] === 'take'));
      if (step.verdict === 'end') return T.end(step, run.target);
      if (step.verdict === 'over') return T.over(step, run.target);
      if (step.verdict === 'short') return T.short(step, run.numbers.slice(step.i).reduce((a, b) => a + b, 0), run.target);
      return T.go(step, run.numbers, T.decided(step, run.numbers));
    }
  });

  function change() {
    run = start();
    mark();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  mark();
  return () => stepper.stop();
}
