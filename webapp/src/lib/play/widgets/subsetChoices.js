import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { createStepper } from '../stepper.js';
import { subsetChoices } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.choices;
const SIZES = [2, 3, 4];

/** The take-or-leave recursion one call at a time: the items being decided, left out or taken, the subsets found so far, and the take undone on the way back (lecture 25). */
export function mount(body) {
  let n = 3;
  let run = subsetChoices(n);
  /** @type {HTMLElement[]} */
  let items = [];
  let foundEl = h('ul', { class: 'rs__chips' });
  let callsEl = h('b');
  let waitingEl = h('b');
  let foundCountEl = h('b');
  const meter = (label, value) => h('p', { class: 'ar__meter' }, h('span', {}, label), value);

  const sizeButtons = SIZES.map((size) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { n = size; change(); } }, String(size)));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.items), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.items }, ...sizeButtons))));
  const markSizes = () => sizeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(SIZES[i] === n)));

  function build(stage) {
    items = Array.from({ length: n }, (_, j) => h('span', { class: 'sc__item' }, h('b', {}, T.name(j)), h('small', {})));
    foundEl = h('ul', { class: 'rs__chips', 'aria-label': T.foundLabel });
    callsEl = h('b', { class: 'ar__n' });
    waitingEl = h('b', { class: 'ar__n' });
    foundCountEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'rs' },
      h('div', { class: 'sc__items' }, ...items),
      h('p', { class: 'rs__label' }, T.foundLabel), foundEl,
      h('div', { class: 'ar__meters' }, meter(T.meters.calls, callsEl), meter(T.meters.waiting, waitingEl), meter(T.meters.found, foundCountEl))));
  }

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length, autoPlayMs: 700, build,
    render(i) {
      const step = run.steps[i];
      items.forEach((el, j) => {
        const decided = j < step.path.length;
        const state = decided ? step.path[j] : (step.kind === 'call' && j === step.i ? 'now' : 'later');
        el.className = `sc__item is-${state}`;
        el.querySelector('small').textContent = T.state[state];
      });
      foundEl.replaceChildren(...(step.found.length
        ? step.found.map((subset, k) => h('li', { class: `rs__chip${step.kind === 'leaf' && k === step.found.length - 1 ? ' is-hit' : ''}` }, subset || T.dash))
        : [h('li', { class: 'ar__none' }, T.none)]));
      callsEl.textContent = String(step.calls);
      waitingEl.textContent = String(step.waiting);
      foundCountEl.textContent = String(step.found.length);
    },
    caption(i) {
      const step = run.steps[i];
      if (step.kind === 'start') return T.start(n, run.subsets.length);
      if (i === run.steps.length - 1) return T.done(run);
      if (step.kind === 'call') return T.call(step, T.name, T.decided(step, T.name));
      if (step.kind === 'leaf') return T.leaf(step, T.name, step.found.length);
      return T.undo(step, T.name);
    }
  });

  function change() {
    run = subsetChoices(n);
    markSizes();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  markSizes();
  return () => stepper.stop();
}
