import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { orderRun } from '../traces/tally.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.orderTally;

/** Sort Array in given Order: count the list, walk the order and write each number as often as it was counted (lecture 49). */
export function mount(body) {
  let preset = T.presets[0];
  let run = orderRun(preset.a, preset.b);
  let inRow = null;
  let outRow = null;
  let tableEl = null;
  let looksEl = null;
  let slowEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    inRow = cellRow(preset.a, { label: T.inRow });
    outRow = cellRow(preset.a.map(() => '·'), { label: T.outRow });
    tableEl = h('p', { class: 'fl__legend' });
    looksEl = h('b', { class: 'ar__n' });
    slowEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.order(preset.b)), inRow.el, tableEl, outRow.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), key('hit', T.zones.written), key('range', T.zones.waiting)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), looksEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.slow), slowEl))));
  }

  const stepper = createStepper(body, {
    label: 'Sorting by a given order with a table of counts', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const now = step.kind === 'walk' || step.kind === 'rest' ? step.x : null;
      inRow.mark((k) => (now !== null && preset.a[k] === now ? 'now' : step.out.includes(preset.a[k]) ? 'hit' : 'range'));
      outRow.mark((k) => (k < step.out.length ? (now !== null && step.out[k] === now ? 'now' : 'hit') : 'dim'));
      preset.a.forEach((_, k) => outRow.value(k, k < step.out.length ? step.out[k] : '·'));
      tableEl.textContent = T.table(step.table);
      looksEl.textContent = String(step.looks);
      slowEl.textContent = String(run.slow);
    },
    caption(s) {
      const step = run.steps[s];
      const base = { n: preset.a.length, m: preset.b.length };
      if (step.kind === 'start') return T.start({ ...base, ...step });
      if (step.kind === 'done') return T.done({ ...base, ...step });
      return T[step.kind]({ ...base, ...step });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = orderRun(preset.a, preset.b);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
