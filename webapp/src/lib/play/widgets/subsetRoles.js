import { h } from '../dom.js';
import { PLAY_APPROACH } from '../../../config/play-approach.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { subsetRoles } from '../traces/approach.js';

export const SHEET = 'approach';
const T = PLAY_APPROACH.subsets;

/** Every subset of a few sorted values, and for each value the subsets where it is the largest and the ones where it is the smallest: 2^i of the first and 2^(n - 1 - i) of the second (lecture 18). */
export function mount(body) {
  let preset = T.presets[0];
  let run = subsetRoles(preset.values);
  let row = null;
  let chips = [];
  let meters = {};

  const buttons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'sr__key' }, h('i', { class: `sr__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(run.sorted, { label: T.row });
    // the subsets by size, then in the order of the values: {1}, {2}, {3}, {1, 2}, ...
    const ordered = run.subsets.slice().sort((p, q) => p.items.length - q.items.length || p.mask - q.mask);
    chips = ordered.map((subset) => ({ mask: subset.mask, el: h('span', { class: 'sr__chip' }, `{${subset.items.map((i) => run.sorted[i]).join(', ')}}`) }));
    meters = Object.fromEntries(['max', 'min', 'adds', 'total'].map((name) => [name, h('b', { class: 'ar__n' })]));
    stage.replaceChildren(h('div', { class: 'sr' }, row.el,
      h('div', { class: 'sr__chips', role: 'group', 'aria-label': `${run.subsets.length} subsets` }, ...chips.map((c) => c.el)),
      h('p', { class: 'sr__legend' }, key('max', T.keys.max), key('min', T.keys.min), key('both', T.keys.both)),
      h('div', { class: 'ar__meters' }, ...['max', 'min', 'adds', 'total'].map((name) => h('p', { class: 'ar__meter' }, h('span', {}, T.meters[name]), meters[name])))));
  }

  const stepper = createStepper(body, {
    label: 'Largest and smallest of every subset', unit: T.unit, count: run.sorted.length + 1, autoPlayMs: 2200, build,
    render(s) {
      const step = s === 0 ? null : run.steps[s - 1];
      row.mark((i) => (step && i === step.i ? 'now' : ''));
      row.pointers(step ? { i: step.i } : {});
      const asMax = new Set(step ? step.asMax : []);
      const asMin = new Set(step ? step.asMin : []);
      chips.forEach(({ mask, el }) => {
        const state = asMax.has(mask) && asMin.has(mask) ? 'both' : asMax.has(mask) ? 'max' : asMin.has(mask) ? 'min' : '';
        el.className = state ? `sr__chip is-${state}` : 'sr__chip';
      });
      meters.max.textContent = step ? String(step.asMax.length) : '–';
      meters.min.textContent = step ? String(step.asMin.length) : '–';
      meters.adds.textContent = step ? String(step.contribution) : '–';
      meters.total.textContent = step ? String(step.running) : '0';
    },
    caption(s) {
      if (s === 0) return T.start(run.sorted.length, run.subsets.length);
      return T.step(run.steps[s - 1], run.sorted.length) + (s === run.sorted.length ? T.done(run.total) : '');
    }
  });

  function pick(next) {
    preset = next;
    run = subsetRoles(next.values);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    build(stepper.stage);
    stepper.setCount(run.sorted.length + 1, 0);
  }
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  return () => stepper.stop();
}
