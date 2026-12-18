import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { singlePairsRun } from '../traces/searching.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.singlePairs;

/** The single element of a sorted list of pairs, found by halving on the pair numbers (lecture 45). */
export function mount(body) {
  let preset = T.presets[0];
  let run = singlePairsRun(preset.values);
  let row = null;
  let loopsEl = null;
  let leftEl = null;
  let scanEl = null;

  const listButtons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseList), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseList }, ...listButtons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(preset.values, { label: T.row });
    loopsEl = h('b', { class: 'ar__n' });
    leftEl = h('b', { class: 'ar__n' });
    scanEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, row.el,
      h('p', { class: 'fl__legend' }, key('range', T.zones.range), key('now', T.zones.now), key('dim', T.zones.out)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), loopsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.left), leftEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.scan), scanEl))));
  }

  const stepper = createStepper(body, {
    label: 'The single element of sorted pairs', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const done = step.kind === 'done';
      // pair k is the places 2k and 2k + 1 (the last pair is the last place alone)
      const pairOf = (k) => k >> 1;
      row.mark((k) => {
        if (done) return k === run.place ? 'hit' : 'dim';
        if (step.kind === 'look' && pairOf(k) === step.mid) return 'now';
        return pairOf(k) >= step.lo && pairOf(k) <= step.hi ? 'range' : 'dim';
      });
      row.pointers(done ? { single: run.place } : step.kind === 'look' ? { lo: 2 * step.lo, mid: 2 * step.mid, hi: 2 * step.hi } : { lo: 2 * step.lo, hi: 2 * step.hi });
      loopsEl.textContent = String(step.looks);
      leftEl.textContent = String(done ? 1 : step.hi - step.lo + 1);
      scanEl.textContent = done ? String(run.scan) : '–';
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(preset.values.length, step.hi);
      if (step.kind === 'look') return T.look(step);
      return T.done({ ...step, scan: run.scan });
    }
  });

  function press() {
    listButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset)));
  }

  function change(next) {
    preset = next;
    run = singlePairsRun(preset.values);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
