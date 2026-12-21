import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { monotoneRun } from '../traces/monotone.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.monotoneStack;

/** The next greater value with a stack (lecture 57): a value that is greater than the top gives the top its answer, and then waits itself. */
export function mount(body) {
  let preset = T.presets[0];
  let run = monotoneRun(preset.values);
  let values = null;
  let answers = null;
  let stack = null;
  let pushesEl = null;
  let popsEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    const n = preset.values.length;
    values = cellRow(preset.values, { label: T.values });
    answers = cellRow(Array.from({ length: n }, () => T.unknown), { label: T.answers });
    stack = cellRow(Array.from({ length: n }, () => T.empty), { label: T.stack });
    pushesEl = h('b', { class: 'ar__n' });
    popsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.values), values.el,
      h('p', { class: 'fl__legend' }, T.answers), answers.el,
      h('p', { class: 'fl__legend' }, T.stack), stack.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('done', T.zones.done)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pushes), pushesEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pops), popsEl))));
  }

  const stepper = createStepper(body, {
    label: 'The next greater value with a stack', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const n = preset.values.length;
      values.mark((i) => (i === step.i ? 'now' : i < step.i ? 'done' : ''));
      values.pointers({ i: step.i });
      for (let i = 0; i < n; i++) {
        const a = step.answers[i];
        answers.value(i, a === null ? T.unknown : a === -1 ? T.none : a);
        stack.value(i, i < step.stack.length ? preset.values[step.stack[i]] : T.empty);
      }
      answers.mark((i) => (step.kind === 'pop' && i === step.popped ? 'now' : step.answers[i] === null ? '' : 'done'));
      stack.mark((i) => (i < step.stack.length ? (i === step.stack.length - 1 ? 'now' : 'done') : ''));
      stack.pointers(step.stack.length ? { top: step.stack.length - 1 } : {});
      pushesEl.textContent = String(step.pushes);
      popsEl.textContent = String(step.pops);
    },
    caption(s) {
      const step = run.steps[s];
      return T[step.kind]({
        n: preset.values.length, i: step.i, value: preset.values[step.i], popped: step.popped,
        poppedValue: preset.values[step.popped], stackValues: step.stack.map((p) => preset.values[p]),
        leftValues: (step.left || []).map((p) => preset.values[p])
      });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = monotoneRun(preset.values);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
