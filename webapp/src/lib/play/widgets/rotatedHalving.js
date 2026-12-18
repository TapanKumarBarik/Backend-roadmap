import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { rotatedRun } from '../traces/searching.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.rotated;

/** The smallest item of a rotated sorted list, found by halving on "is it at most the last item?" (lecture 46). */
export function mount(body) {
  let preset = T.presets[0];
  let run = rotatedRun(preset.values);
  let row = null;
  let loopsEl = null;
  let leftEl = null;

  const listButtons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseList), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseList }, ...listButtons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(preset.values, { label: T.row });
    loopsEl = h('b', { class: 'ar__n' });
    leftEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, row.el,
      h('p', { class: 'fl__legend' }, key('range', T.zones.range), key('now', T.zones.now), key('dim', T.zones.out)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), loopsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.left), leftEl))));
  }

  const stepper = createStepper(body, {
    label: 'Finding the smallest item of a rotated list', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const done = step.kind === 'done';
      row.mark((k) => {
        if (done) return k === run.place ? 'hit' : 'dim';
        if (step.kind === 'look' && k === step.mid) return 'now';
        return k >= step.lo && k <= step.hi ? 'range' : 'dim';
      });
      row.pointers(done ? { smallest: run.place } : step.kind === 'look' ? { lo: step.lo, mid: step.mid, hi: step.hi } : { lo: step.lo, hi: step.hi });
      loopsEl.textContent = String(step.looks);
      leftEl.textContent = String(done ? 1 : step.hi - step.lo + 1);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(preset.values.length, step.last);
      if (step.kind === 'look') return T.look(step);
      return T.done(step, preset.values.length);
    }
  });

  function press() {
    listButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset)));
  }

  function change(next) {
    preset = next;
    run = rotatedRun(preset.values);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
