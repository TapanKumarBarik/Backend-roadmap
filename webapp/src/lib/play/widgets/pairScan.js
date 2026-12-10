import { h } from '../dom.js';
import { PLAY_APPROACH } from '../../../config/play-approach.js';
import { cellRow } from '../cells.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { pairScan } from '../traces/approach.js';

export const SHEET = 'approach';
const T = PLAY_APPROACH.scan;

/** Counting the pairs of a list whose sum is at most a limit: sort, then a pointer at each end, and every look adds a whole block of pairs or drops the largest value (lecture 18). */
export function mount(body) {
  let preset = T.presets[0];
  let values = preset.values;
  let limit = preset.limit;
  let run = pairScan(values, limit);
  let row = null;
  let pairsEl = null;
  let looksEl = null;

  const listButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  const limitControls = numberControls(T.limit, 40, 0, limit, T.limits, T.tryLimit, (next) => { limit = next; change(); });
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...listButtons))),
    limitControls.el);

  const key = (state, words) => h('span', { class: 'sc__key' }, h('i', { class: `sc__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(run.sorted, { label: T.row });
    pairsEl = h('b', { class: 'ar__n' });
    looksEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'sc' }, row.el,
      h('p', { class: 'sc__legend' }, key('now', T.zones.now), key('hit', T.zones.hit), key('range', T.zones.range), key('gone', T.zones.gone)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pairs), pairsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), looksEl))));
  }

  const stepper = createStepper(body, {
    label: 'Counting pairs from both ends', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(s) {
      const step = run.steps[s];
      const finished = step.kind === 'done';
      row.mark((i) => {
        if (finished || i < step.lo || i > step.hi) return 'done';
        if (i === step.lo || i === step.hi) return 'now';
        return step.kind === 'take' ? 'hit' : 'range';
      });
      row.pointers(finished ? {} : { lo: step.lo, hi: step.hi });
      pairsEl.textContent = String(step.count);
      looksEl.textContent = String(run.steps.slice(0, s + 1).filter((x) => x.kind === 'take' || x.kind === 'drop').length);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(run.sorted.length, limit);
      if (step.kind === 'done') return T.done(run.count, run.steps.length - 2, run.sorted.length).trim();
      const a = run.sorted[step.lo];
      const b = run.sorted[step.hi];
      return step.kind === 'take' ? T.take(step, a, b) : T.drop(step, a, b);
    }
  });

  function pick(next) {
    preset = next;
    values = next.values;
    limit = next.limit;
    limitControls.input.value = String(limit);
    change();
  }

  function change() {
    run = pairScan(values, limit);
    listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    markPresets(limitControls, T.limits, limit);
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  markPresets(limitControls, T.limits, limit);
  return () => stepper.stop();
}
