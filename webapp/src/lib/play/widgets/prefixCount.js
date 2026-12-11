import { h } from '../dom.js';
import { PLAY_HASHING } from '../../../config/play-hashing.js';
import { cellRow } from '../cells.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { prefixCount } from '../traces/keys.js';

export const SHEET = 'hashing';
const T = PLAY_HASHING.count;

/** Counting the runs of a list that add up to k with a map of running totals: for each value, look up total - k among the earlier totals, then store the total (lecture 20). */
export function mount(body) {
  let preset = T.presets[0];
  let values = preset.values;
  let k = preset.k;
  let run = prefixCount(values, k);
  let valueRow = null;
  let totalRow = null;
  let seenEl = null;
  let foundEl = null;
  let pairsEl = null;

  const listButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  const kControls = numberControls(T.k, 30, -30, k, T.ks, T.tryK, (next) => { k = next; change(); });
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...listButtons))),
    kControls.el);

  const key = (state, words) => h('span', { class: 'tt__key' }, h('i', { class: `tt__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    valueRow = cellRow(values, { label: T.row });
    totalRow = cellRow(run.totals.map(() => T.notYet), { label: T.totalsRow });
    seenEl = h('span', { class: 'pl__chips' });
    foundEl = h('b', { class: 'ar__n' });
    pairsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'tt' },
      h('p', { class: 'tt__label' }, T.row), valueRow.el,
      h('p', { class: 'tt__label' }, T.totalsRow), totalRow.el,
      h('div', { class: 'pl__seen' }, h('p', { class: 'tt__label' }, T.mapLabel), seenEl),
      h('p', { class: 'tt__legend' }, key('now', T.keys.now), key('hit', T.keys.hit), key('range', T.keys.range)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.found), foundEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pairs), pairsEl))));
  }

  const stepper = createStepper(body, {
    label: 'Counting runs with a map of totals', unit: T.unit, count: run.steps.length, autoPlayMs: 1800, build,
    render(s) {
      const step = run.steps[s];
      const finished = step.kind === 'done';
      const reached = step.kind === 'start' ? 0 : step.i;
      const inRun = new Set(step.runs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
      for (let i = 0; i < run.totals.length; i += 1) totalRow.value(i, i <= reached ? run.totals[i] : T.notYet);
      totalRow.mark((i) => {
        if (step.kind === 'value' && i === step.i) return 'now';
        if (step.starts.includes(i)) return 'hit';
        return i <= reached ? 'done' : '';
      });
      valueRow.mark((i) => {
        if (inRun.has(i)) return 'range';
        if (step.kind === 'value' && i === step.i - 1) return 'now';
        return i < reached ? 'done' : '';
      });
      valueRow.pointers(step.kind === 'value' ? { x: step.i - 1 } : {});
      seenEl.replaceChildren(...step.seen.map(([total, times]) => h('span', { class: `pl__chip${step.kind === 'value' && total === step.need && step.hits > 0 ? ' is-hit' : ''}` }, `${total} → ${times}`)));
      foundEl.textContent = String(step.count);
      pairsEl.textContent = String((values.length * (values.length + 1)) / 2);
      if (finished) valueRow.mark(() => 'done');
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(values.length, k);
      if (step.kind === 'done') return T.done(run.count, values.length).trim();
      return T.value(step, k, values);
    }
  });

  function pick(next) {
    preset = next;
    values = next.values;
    k = next.k;
    kControls.input.value = String(k);
    change();
  }

  function change() {
    run = prefixCount(values, k);
    listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    markPresets(kControls, T.ks, k);
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  markPresets(kControls, T.ks, k);
  return () => stepper.stop();
}
