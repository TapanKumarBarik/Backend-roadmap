import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { lruRun } from '../traces/lru.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.lruOrder;

/** A cache that drops the entry used least recently (lecture 55): the keys are drawn from the least recent to the most recent, and every get or put moves its key to the most recent end. */
export function mount(body) {
  let preset = T.presets[0];
  let run = lruRun(preset.capacity, preset.ops);
  let slots = null;
  let hitsEl = null;
  let missesEl = null;
  let evictEl = null;
  let readEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);
  const opText = (op) => (op.kind === 'put' ? `put ${op.key} = ${op.value}` : `get ${op.key}`);

  function build(stage) {
    slots = cellRow(Array.from({ length: preset.capacity }, () => T.empty), { label: T.slots });
    readEl = h('p', { class: 'fl__legend' }, T.ops(preset.ops.map(opText)));
    hitsEl = h('b', { class: 'ar__n' });
    missesEl = h('b', { class: 'ar__n' });
    evictEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.slots), slots.el, readEl,
      h('p', { class: 'fl__legend' }, key('now', T.zones.touched)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.hits), hitsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.misses), missesEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.evictions), evictEl))));
  }

  const stepper = createStepper(body, {
    label: 'A cache that drops the entry used least recently', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(s) {
      const step = run.steps[s];
      for (let i = 0; i < preset.capacity; i++) {
        const k = step.order[i];
        slots.value(i, k === undefined ? T.empty : `${k}:${step.values[k]}`);
      }
      slots.mark((i) => (step.key !== undefined && step.order[i] === step.key ? 'now' : ''));
      const ptr = {};
      if (step.order.length) {
        ptr[T.oldest] = 0;
        ptr[T.newest] = step.order.length - 1;
      }
      slots.pointers(ptr);
      hitsEl.textContent = String(step.hits);
      missesEl.textContent = String(step.misses);
      evictEl.textContent = String(step.evictions);
    },
    caption(s) {
      const step = run.steps[s];
      return T[step.kind]({ capacity: preset.capacity, key: step.key, value: step.value, evicted: step.evicted, result: step.result, order: step.order, hits: step.hits, misses: step.misses, evictions: step.evictions });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = lruRun(preset.capacity, preset.ops);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
