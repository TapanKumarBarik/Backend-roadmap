import { h } from '../dom.js';
import { PLAY_HASHING } from '../../../config/play-hashing.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { totalTwice } from '../traces/hashing.js';

export const SHEET = 'hashing';
const T = PLAY_HASHING.totals;

/** Running totals of a list, and the moment a total comes round again: the values between the two places add up to zero (lecture 19). */
export function mount(body) {
  let preset = T.presets[0];
  let values = preset.values;
  let run = totalTwice(values);
  let valueRow = null;
  let totalRow = null;
  let longestEl = null;
  let repeatsEl = null;

  const listButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...listButtons))));

  const key = (state, words) => h('span', { class: 'tt__key' }, h('i', { class: `tt__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    valueRow = cellRow(values, { label: T.row });
    totalRow = cellRow(run.totals.map(() => T.notYet), { label: T.totalsRow });
    longestEl = h('b', { class: 'ar__n' });
    repeatsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'tt' },
      h('p', { class: 'tt__label' }, T.row), valueRow.el,
      h('p', { class: 'tt__label' }, T.totalsRow), totalRow.el,
      h('p', { class: 'tt__legend' }, key('now', T.keys.now), key('hit', T.keys.hit), key('range', T.keys.range)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.longest), longestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.repeats), repeatsEl))));
  }

  const stepper = createStepper(body, {
    label: 'A running total seen twice', unit: T.unit, count: run.steps.length, autoPlayMs: 1700, build,
    render(s) {
      const step = run.steps[s];
      const finished = step.kind === 'done';
      const span = step.kind === 'repeat' ? [step.start, step.k - 1] : finished ? step.where : null;
      const ends = step.kind === 'repeat' ? [step.start, step.k] : finished && step.where ? [step.where[0], step.where[1] + 1] : [];
      for (let i = 0; i < run.totals.length; i += 1) totalRow.value(i, i <= step.k ? run.totals[i] : T.notYet);
      totalRow.mark((i) => {
        if (ends.includes(i)) return 'hit';
        if (!finished && i === step.k) return 'now';
        return i <= step.k ? 'done' : '';
      });
      valueRow.mark((i) => {
        if (span && i >= span[0] && i <= span[1]) return 'range';
        if (step.kind === 'new' && i === step.k - 1) return 'now';
        return i < step.k ? 'done' : '';
      });
      totalRow.pointers(finished ? {} : { k: step.k });
      longestEl.textContent = String(step.best);
      repeatsEl.textContent = String(run.steps.slice(0, s + 1).filter((x) => x.kind === 'repeat').length);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(values.length);
      if (step.kind === 'done') return T.done(run.best, run.where, values).trim();
      return step.kind === 'new' ? T.fresh(step) : T.repeat(step, values);
    }
  });

  function pick(next) {
    preset = next;
    values = next.values;
    change();
  }

  function change() {
    run = totalTwice(values);
    listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  return () => stepper.stop();
}
