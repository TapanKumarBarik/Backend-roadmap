import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { windowMaxRun } from '../traces/windowMax.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.monotoneDeque;

/** The maximum of every window of k numbers with a deque of positions whose values go down from the front to the back (lecture 61). */
export function mount(body) {
  let preset = T.presets[0];
  let run = windowMaxRun(preset.values, preset.k);
  let row = null;
  let queue = null;
  let answers = null;
  let looksEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    const n = preset.values.length;
    row = cellRow(preset.values, { label: T.row });
    queue = cellRow(Array.from({ length: n }, () => T.blank), { label: T.deque });
    answers = cellRow(Array.from({ length: Math.max(1, n - preset.k + 1) }, () => T.blank), { label: T.answers });
    looksEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.row), row.el,
      h('p', { class: 'fl__legend' }, T.deque), queue.el,
      h('p', { class: 'fl__legend' }, T.answers), answers.el,
      h('p', { class: 'fl__legend' }, key('range', T.zones.window), ' ', key('now', T.zones.now), ' ', key('hit', T.zones.kept)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), looksEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.slow), h('b', { class: 'ar__n' }, String(run.slowLooks))))));
  }

  const stepper = createStepper(body, {
    label: 'The maximum of every window with a deque', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const k = preset.k;
      const lo = Math.max(0, step.i - k + 1);
      row.mark((i) => (i === step.i ? 'now' : step.deque.includes(i) ? 'hit' : step.i >= 0 && i >= lo && i <= step.i ? 'range' : ''));
      row.pointers(step.i >= 0 ? { i: step.i } : {});
      for (let j = 0; j < queue.length; j++) queue.value(j, j < step.deque.length ? preset.values[step.deque[j]] : T.blank);
      queue.mark((j) => (j < step.deque.length ? 'hit' : ''));
      queue.pointers(step.deque.length ? { front: 0, back: step.deque.length - 1 } : {});
      for (let j = 0; j < answers.length; j++) answers.value(j, step.out[j] ?? T.blank);
      answers.mark((j) => (j < step.out.length ? 'done' : ''));
      looksEl.textContent = String(step.looks);
    },
    caption(s) {
      const step = run.steps[s];
      const at = step.at;
      return T[step.kind]({ k: preset.k, n: preset.values.length, i: step.i, value: preset.values[Math.max(0, step.i)], at, gone: preset.values[Math.max(0, at)], max: step.max, out: step.out, looks: step.looks, slow: run.slowLooks, size: step.deque.length });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = windowMaxRun(preset.values, preset.k);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
