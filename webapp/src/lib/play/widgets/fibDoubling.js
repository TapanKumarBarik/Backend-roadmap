import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { createStepper } from '../stepper.js';
import { fibDoublingSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.fibDoubling;

/** Fibonacci by doubling: the pair for n is made from the pair for n // 2, so the calls go down by halving and the pairs are made on the way back up (lecture 40). */
export function mount(body) {
  let choice = 0;
  let n = T.presets[choice];
  let run = fibDoublingSteps(n);
  let listEl = null;
  const valueEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, `F(${preset})`));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    listEl = h('ol', { class: 'fd', 'aria-label': T.levels });
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.levels), listEl,
      h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.pair), valueEl))));
  }

  const stepper = createStepper(body, {
    label: 'Fibonacci by doubling', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      // a level is worked out once the steps have gone up past it; the one being worked out now is lit
      const rows = run.levels.map((level, k) => {
        const done = i > 0 && k >= (step.level ?? run.levels.length);
        const pair = done ? run.steps.find((s) => s.level === k)?.pair : null;
        const state = i > 0 && k === step.level ? 'now' : done ? 'done' : 'open';
        return h('li', { class: `fd__row is-${state}` }, h('b', {}, `n = ${level}`), pair ? h('span', {}, `(${pair[0]}, ${pair[1]})`) : h('span', { class: 'fd__open' }, '·'));
      });
      listEl.replaceChildren(...rows);
      valueEl.textContent = step.pair ? `(${step.pair[0]}, ${step.pair[1]})` : '–';
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(n);
      return (i === 1 ? T.base : T.step(step)) + (i === run.steps.length - 1 ? T.done(n, run) : '');
    }
  });

  function change(next) {
    choice = next;
    n = T.presets[choice];
    run = fibDoublingSteps(n);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
