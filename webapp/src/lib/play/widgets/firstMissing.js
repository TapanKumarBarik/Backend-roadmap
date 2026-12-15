import { h } from '../dom.js';
import { PLAY_ARRAYS } from '../../../config/play-arrays.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { firstMissingSteps } from '../traces/arrays.js';

export const SHEET = 'arrays';
const T = PLAY_ARRAYS.firstMissing;

/** The first missing positive by swapping every value v in 1..n to index v - 1 (lecture 31): a cell is solid when it holds its own number. */
export function mount(body) {
  let choice = 0;
  let values = T.presets[choice].values;
  let run = firstMissingSteps(values);
  let row = cellRow(values, { label: T.choose });
  const answerEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    row = cellRow(values, { label: T.choose });
    stage.replaceChildren(h('div', { class: 'kd' }, row.el,
      h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.answer), answerEl))));
  }

  const stepper = createStepper(body, {
    label: 'The first missing positive', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(i) {
      const step = run.steps[i];
      step.a.forEach((v, k) => row.value(k, v));
      const finished = step.kind === 'answer';
      row.mark((k) => {
        if (finished && step.answer <= values.length && k === step.answer - 1) return 'now';
        if (step.kind === 'swap' && (k === step.j || k === step.i)) return k === step.j ? 'hit' : 'now';
        return step.a[k] === k + 1 ? 'hit' : '';
      });
      row.pointers(step.kind === 'swap' ? { i: step.i, home: step.j } : {});
      answerEl.textContent = finished ? String(step.answer) : '—';
    },
    caption(i) {
      const step = run.steps[i];
      if (step.kind === 'start') return T.start(values);
      if (step.kind === 'swap') return T.swap(step);
      return T.done(step, values.length);
    }
  });

  function change(next) {
    choice = next;
    values = T.presets[choice].values;
    run = firstMissingSteps(values);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
