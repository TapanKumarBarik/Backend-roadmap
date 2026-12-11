import { h } from '../dom.js';
import { PLAY_HASHING } from '../../../config/play-hashing.js';
import { cellRow } from '../cells.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { windowCounts } from '../traces/keys.js';

export const SHEET = 'hashing';
const T = PLAY_HASHING.window;

/** How many different numbers are in each window of k neighbours, with a map of counts that gains one number and loses one at every step (lecture 20). */
export function mount(body) {
  let preset = T.presets[0];
  let values = preset.values;
  let k = preset.k;
  let run = windowCounts(values, k);
  let row = null;
  let mapEl = null;
  let answersEl = null;
  let distinctEl = null;
  let updatesEl = null;
  let againEl = null;

  const listButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  const kControls = numberControls(T.k, 12, 1, k, T.ks, T.tryK, (next) => { k = next; change(); });
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...listButtons))),
    kControls.el);

  const key = (state, words) => h('span', { class: 'tt__key' }, h('i', { class: `tt__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(values, { label: T.row });
    mapEl = h('span', { class: 'pl__chips' });
    answersEl = h('span', { class: 'pl__chips' });
    distinctEl = h('b', { class: 'ar__n' });
    updatesEl = h('b', { class: 'ar__n' });
    againEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'tt' },
      h('p', { class: 'tt__label' }, T.row), row.el,
      h('p', { class: 'tt__legend' }, key('range', T.keys.range), key('now', T.keys.now)),
      h('div', { class: 'pl__seen' }, h('p', { class: 'tt__label' }, T.mapLabel), mapEl),
      h('div', { class: 'pl__seen' }, h('p', { class: 'tt__label' }, T.answersLabel), answersEl),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.distinct), distinctEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.updates), updatesEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.again), againEl))));
  }

  const stepper = createStepper(body, {
    label: 'A count map that slides along the list', unit: T.unit, count: run.steps.length, autoPlayMs: 1700, build,
    render(s) {
      const step = run.steps[s];
      const [from, to] = step.window ?? [-1, -1];
      row.mark((i) => {
        if (step.kind === 'step' && i === step.i) return 'now';
        if (i >= from && i <= to) return 'range';
        return step.kind === 'start' ? '' : i < from ? 'done' : '';
      });
      row.pointers(step.kind === 'step' && step.distinct !== null ? { left: from, right: to } : step.kind === 'step' ? { right: step.i } : {});
      mapEl.replaceChildren(...(step.table.length
        ? step.table.map(([number, times]) => h('span', { class: `pl__chip${step.kind === 'step' && number === step.added ? ' is-hit' : ''}` }, `${number} → ${times}`))
        : [h('span', { class: 'pl__empty' }, T.mapEmpty)]));
      answersEl.replaceChildren(...(step.answers.length
        ? step.answers.map((n) => h('span', { class: 'pl__chip' }, String(n)))
        : [h('span', { class: 'pl__empty' }, T.mapEmpty)]));
      distinctEl.textContent = step.distinct === null ? '·' : String(step.distinct);
      updatesEl.textContent = String(step.updates);
      againEl.textContent = String(k * step.answers.length);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(values.length, k);
      if (step.kind === 'done') return T.done(run, k).trim();
      return T.step(step, values);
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
    k = Math.min(k, values.length);
    run = windowCounts(values, k);
    listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    markPresets(kControls, T.ks, k);
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  markPresets(kControls, T.ks, k);
  return () => stepper.stop();
}
