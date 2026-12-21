import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { traversalRun } from '../traces/traversal.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.traversalStack;

/** Preorder, inorder and postorder of a binary tree with one stack and no recursion (lecture 58). */
export function mount(body) {
  let preset = T.presets[0];
  let run = traversalRun(preset.values, preset.order);
  let tree = null;
  let stack = null;
  let order = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);
  const shown = (i) => (preset.values[i] === null ? T.empty : preset.values[i]);

  function build(stage) {
    const n = preset.values.length;
    tree = cellRow(preset.values.map((v) => (v === null ? T.empty : v)), { label: T.tree });
    stack = cellRow(Array.from({ length: n }, () => T.empty), { label: T.stack });
    order = cellRow(Array.from({ length: n }, () => T.empty), { label: T.order });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.tree), tree.el,
      h('p', { class: 'fl__legend' }, T.stack), stack.el,
      h('p', { class: 'fl__legend' }, T.order), order.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('done', T.zones.done))));
  }

  const stepper = createStepper(body, {
    label: 'A tree traversal with a stack', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const n = preset.values.length;
      tree.mark((i) => (i === step.at ? 'now' : step.order.includes(i) ? 'done' : ''));
      for (let i = 0; i < n; i++) {
        stack.value(i, i < step.stack.length ? shown(step.stack[i]) : T.empty);
        order.value(i, i < step.order.length ? shown(step.order[i]) : T.empty);
      }
      stack.mark((i) => (i < step.stack.length ? (i === step.stack.length - 1 ? 'now' : 'done') : ''));
      stack.pointers(step.stack.length ? { top: step.stack.length - 1 } : {});
      order.mark((i) => (i < step.order.length ? 'done' : ''));
    },
    caption(s) {
      const step = run.steps[s];
      return T[step.kind]({
        n: run.order.length, value: shown(step.at), to: shown(step.to), pushed: (step.pushed || []).map(shown), order: preset.order,
        stackValues: step.stack.map(shown), seen: step.order.map(shown)
      });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = traversalRun(preset.values, preset.order);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
