import { h } from '../dom.js';
import { PLAY_PREFIX } from '../../../config/play-prefix.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { leaderBruteComparisons, leaderRun } from '../traces/prefix.js';

export const SHEET = 'prefix';
const T = PLAY_PREFIX.leaders;

/** Walking from the sea and carrying the tallest tower seen so far: the towers taller than all those to their right see the sea (lecture 12). */
export function mount(body) {
  let choice = 0;
  let heights = T.presets[choice].heights;
  let run = leaderRun(heights);
  let row = null;
  let tallestEl = null;
  let foundEl = null;

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    row = cellRow(heights, { label: T.row });
    tallestEl = h('b', { class: 'ar__n' });
    foundEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'ld' }, row.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.tallest), tallestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.found), foundEl))));
  }

  const stepper = createStepper(body, {
    label: 'Towers that see the sea', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      row.mark((k) => (step.i == null || k < step.i ? '' : k === step.i ? (step.leader ? 'hit' : 'now') : step.found.includes(k) ? 'hit' : 'done'));
      row.pointers(step.i == null ? {} : { i: step.i });
      tallestEl.textContent = step.tallest == null ? T.nothing : String(step.tallest);
      foundEl.textContent = step.found.length ? step.found.map((k) => heights[k]).join(', ') : T.nothing;
    },
    caption(s) {
      if (s === 0) return T.start;
      const step = run.steps[s];
      const before = run.steps[s - 1].tallest;
      const text = s === 1 ? T.first(step.i, heights[step.i]) : step.leader ? T.leader(step.i, heights[step.i], before) : T.hidden(step.i, heights[step.i], before);
      return text + (s === run.steps.length - 1 ? T.done(heights.length, run.leaders, leaderBruteComparisons(heights)) : '');
    }
  });

  function change(next) {
    choice = next;
    heights = T.presets[choice].heights;
    run = leaderRun(heights);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
