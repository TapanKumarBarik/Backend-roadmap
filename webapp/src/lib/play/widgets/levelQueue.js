import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { levelRun } from '../traces/levels.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.levelQueue;

/** The levels of a binary tree with a queue, and three ways of writing a level down (lecture 59). */
export function mount(body) {
  let preset = T.presets[0];
  let run = levelRun(preset.values, preset.mode);
  let tree = null;
  let queue = null;
  let out = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);
  const shown = (i) => (preset.values[i] === null ? T.empty : preset.values[i]);

  function build(stage) {
    const n = preset.values.length;
    tree = cellRow(preset.values.map((v) => (v === null ? T.empty : v)), { label: T.tree });
    queue = cellRow(Array.from({ length: n }, () => T.empty), { label: T.queue });
    out = cellRow(Array.from({ length: n }, () => T.empty), { label: T.out[preset.mode] });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.tree), tree.el,
      h('p', { class: 'fl__legend' }, T.queue), queue.el,
      h('p', { class: 'fl__legend' }, T.out[preset.mode]), out.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('done', T.zones.done))));
  }

  const stepper = createStepper(body, {
    label: 'The levels of a tree with a queue', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const n = preset.values.length;
      tree.mark((i) => (i === step.at ? 'now' : step.out.includes(i) ? 'done' : step.level.includes(i) ? 'now' : ''));
      for (let i = 0; i < n; i++) {
        queue.value(i, i < step.queue.length ? shown(step.queue[i]) : T.empty);
        out.value(i, i < step.out.length ? shown(step.out[i]) : T.empty);
      }
      queue.mark((i) => (i < step.queue.length ? (i < (step.kind === 'level' ? step.size : 0) ? 'now' : 'done') : ''));
      queue.pointers(step.queue.length ? { front: 0 } : {});
      out.mark((i) => (i < step.out.length ? 'done' : ''));
    },
    caption(s) {
      const step = run.steps[s];
      return T[step.kind]({
        n: preset.values.filter((v) => v !== null).length, mode: preset.mode, depth: step.depth, size: step.size, value: shown(step.at),
        pushed: (step.pushed || []).map(shown), added: (step.added || []).map(shown), seen: step.out.map(shown),
        levelValues: step.level.map(shown), levels: step.levels
      });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = levelRun(preset.values, preset.mode);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
