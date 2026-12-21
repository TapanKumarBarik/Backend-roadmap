import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { ringRun } from '../traces/ring.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.ringQueue;

/** A queue kept in a fixed row of cells with a head and a count (lecture 60): people join at the tail, are served at the head, and the tail wraps round to cell 0. */
export function mount(body) {
  let preset = T.presets[0];
  let run = ringRun(preset.capacity, preset.ops);
  let cells = null;
  let served = null;
  let countEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    const outs = Math.max(1, preset.ops.filter((op) => op === 'out').length);
    cells = cellRow(Array.from({ length: preset.capacity }, () => T.blank), { label: T.cells });
    served = cellRow(Array.from({ length: outs }, () => T.blank), { label: T.served });
    countEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.cells), cells.el,
      h('p', { class: 'fl__legend' }, T.served), served.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('done', T.zones.done), ' ', key('dim', T.zones.stale)),
      h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.meters.waiting), countEl))));
  }

  const stepper = createStepper(body, {
    label: 'A queue in a ring of cells', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      for (let i = 0; i < preset.capacity; i++) cells.value(i, step.items[i] ?? T.blank);
      cells.mark((i) => (i === step.at ? 'now' : step.live[i] ? 'done' : step.items[i] === null ? '' : 'dim'));
      const named = { head: step.head };
      if (step.count < preset.capacity) named.tail = step.tail;
      cells.pointers(named);
      for (let i = 0; i < served.length; i++) served.value(i, step.served[i] ?? T.blank);
      served.mark((i) => (i < step.served.length ? 'done' : ''));
      countEl.textContent = String(step.count);
    },
    caption(s) {
      const step = run.steps[s];
      return T[step.kind]({ capacity: preset.capacity, head: step.head, tail: step.tail, at: step.at, value: step.value, wrapped: step.wrapped, count: step.count, served: step.served });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = ringRun(preset.capacity, preset.ops);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
