import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { flagRun } from '../traces/sorting.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.flag;
const MAX = 8;

/** Sorting 0s, 1s and 2s in one pass with three pointers, lo, mid and hi: a 0 goes to the front, a 2 to the back, a 1 stays (lecture 17). */
export function mount(body) {
  let text = T.presets[0].text;
  let run = flagRun([...text].map(Number));
  let row = null;
  let swapsEl = null;

  const buttons = T.presets.map((preset) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(preset.text) }, preset.label));
  const input = h('input', { type: 'text', class: 'lec-input lec-input--plain', maxlength: String(MAX), value: text, inputmode: 'numeric', spellcheck: 'false', 'aria-label': T.own });
  const hint = h('span', { class: 'fl__hint', 'aria-live': 'polite' });
  input.addEventListener('input', () => {
    const clean = input.value.replace(/[^012]/g, '').slice(0, MAX);
    if (clean !== input.value) input.value = clean;
    hint.textContent = clean.length >= 2 ? '' : T.invalid;
    if (clean.length >= 2) change(clean, true);
  });
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons)),
    h('label', { class: 'lec-field' }, h('span', {}, T.own), input, hint)));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow([...text], { label: T.row });
    swapsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, row.el,
      h('p', { class: 'fl__legend' }, key('hit', T.zones.zero), key('range', T.zones.one), key('plain', T.zones.unseen), key('done', T.zones.two)),
      h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.meters.swaps), swapsEl))));
  }

  const stepper = createStepper(body, {
    label: 'Sorting 0s, 1s and 2s', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      // the three blocks the lecture describes: 0s before lo, 1s from lo to mid - 1, 2s after hi, and the value mid is about to look at
      row.mark((i) => (i < step.lo ? 'hit' : i < step.mid ? 'range' : i > step.hi ? 'done' : i === step.mid ? 'now' : ''));
      step.values.forEach((value, i) => row.value(i, value));
      row.pointers({ lo: step.lo, mid: step.mid, hi: step.hi });
      swapsEl.textContent = String(step.swaps);
    },
    caption(s) {
      if (s === 0) return T.start(text.length);
      return T.step(run.steps[s]) + (s === run.steps.length - 1 ? T.done(text.length, s, run.swaps) : '');
    }
  });

  function change(next, typed) {
    text = next;
    run = flagRun([...text].map(Number));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].text === text)));
    if (!typed) { input.value = text; hint.textContent = ''; }
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].text === text)));
  return () => stepper.stop();
}
