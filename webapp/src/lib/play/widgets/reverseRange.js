import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { relinkRun } from '../traces/relink.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.reverseRange;

/** Reversing the nodes from place m to place n of a linked list (lecture 53): each node's next link is turned round, one at a time, and two joins mend the list. */
export function mount(body) {
  let preset = T.presets[0];
  let run = relinkRun(preset.values, preset.m, preset.n);
  let nodes = null;
  let links = null;
  let readEl = null;
  let flipsEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    nodes = cellRow(preset.values, { label: T.nodes });
    links = cellRow(preset.values.map(() => T.none), { label: T.links });
    readEl = h('p', { class: 'fl__legend' });
    flipsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.nodes), nodes.el,
      h('p', { class: 'fl__legend' }, T.links), links.el, readEl,
      h('p', { class: 'fl__legend' }, key('now', T.zones.cur), key('hit', T.zones.prev), key('range', T.zones.range)),
      h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.meters.flips), flipsEl))));
  }

  const stepper = createStepper(body, {
    label: 'Reversing a part of a linked list', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const inRange = (i) => i >= preset.m - 1 && i <= preset.n - 1;
      nodes.mark((i) => {
        if (step.kind === 'flip' && i === step.flipped) return 'now';
        if (step.kind !== 'flip' && i === step.cur) return 'now';
        if (i === step.prev) return 'hit';
        return inRange(i) ? 'range' : '';
      });
      const ptr = {};
      if (step.before >= 0) ptr.before = step.before;
      nodes.pointers(ptr);
      step.next.forEach((to, i) => links.value(i, to === -1 ? T.none : preset.values[to]));
      links.mark((i) => (step.kind === 'flip' && i === step.flipped ? 'now' : ''));
      const read = [];
      for (let at = step.head, guard = 0; at !== -1 && guard <= preset.values.length; at = step.next[at], guard++) read.push(preset.values[at]);
      readEl.textContent = T.read(read);
      flipsEl.textContent = String(step.flips);
    },
    caption(s) {
      const step = run.steps[s];
      const v = preset.values;
      const name = (i) => (i === -1 ? null : v[i]);
      return T[step.kind]({ m: preset.m, n: preset.n, count: preset.n - preset.m + 1, front: name(step.before), flipped: name(step.flipped), to: name(step.target === undefined ? -1 : step.target), after: name(step.cur), first: v[preset.m - 1], last: name(step.prev), order: step.order, flips: step.flips, headNow: name(step.head) });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = relinkRun(preset.values, preset.m, preset.n);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
