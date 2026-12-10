import { h } from '../dom.js';
import { PLAY_HASHING } from '../../../config/play-hashing.js';
import { cellRow } from '../cells.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { pairLookup } from '../traces/hashing.js';

export const SHEET = 'hashing';
const T = PLAY_HASHING.lookup;

/** Two values that add up to a target, found in one pass by asking a table of the values already passed for the other half (lecture 19). */
export function mount(body) {
  let preset = T.presets[0];
  let values = preset.values;
  let target = preset.target;
  let run = pairLookup(values, target);
  let row = null;
  let seenEl = null;
  let lookupsEl = null;
  let pairsEl = null;

  const listButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  const targetControls = numberControls(T.target, 40, 0, target, T.targets, T.tryTarget, (next) => { target = next; change(); });
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...listButtons))),
    targetControls.el);

  function build(stage) {
    row = cellRow(values, { label: T.row });
    seenEl = h('span', { class: 'pl__chips' });
    lookupsEl = h('b', { class: 'ar__n' });
    pairsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'pl' }, row.el,
      h('div', { class: 'pl__seen' }, h('p', { class: 'pl__label' }, T.tableLabel), seenEl),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.lookups), lookupsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pairs), pairsEl))));
  }

  const stepper = createStepper(body, {
    label: 'Looking for the other half', unit: T.unit, count: run.steps.length, autoPlayMs: 1600, build,
    render(s) {
      const step = run.steps[s];
      const at = step.kind === 'found' ? step.at : -1;
      row.mark((i) => {
        if (step.kind === 'found' && (i === step.j || i === step.at)) return 'hit';
        if (step.kind === 'miss' && i === step.j) return 'now';
        if (step.kind === 'start') return '';
        return step.j === undefined || i < step.j ? 'done' : '';
      });
      row.pointers(step.kind === 'miss' ? { j: step.j } : step.kind === 'found' ? { i: step.at, j: step.j } : {});
      seenEl.replaceChildren(...(step.seen.length
        ? step.seen.map(([value, index]) => h('span', { class: `pl__chip${index === at ? ' is-hit' : ''}` }, `${value} → ${index}`))
        : [h('span', { class: 'pl__empty' }, T.tableEmpty)]));
      lookupsEl.textContent = String(step.kind === 'none' ? values.length : step.j === undefined ? 0 : step.j + 1);
      pairsEl.textContent = String((values.length * (values.length - 1)) / 2);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(values.length, target);
      if (step.kind === 'none') return T.none(values.length, target);
      if (step.kind === 'found') return T.found(step, target) + T.foundDone(run.lookups, values.length);
      return T.miss(step, target);
    }
  });

  function pick(next) {
    preset = next;
    values = next.values;
    target = next.target;
    targetControls.input.value = String(target);
    change();
  }

  function change() {
    run = pairLookup(values, target);
    listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    markPresets(targetControls, T.targets, target);
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  markPresets(targetControls, T.targets, target);
  return () => stepper.stop();
}
