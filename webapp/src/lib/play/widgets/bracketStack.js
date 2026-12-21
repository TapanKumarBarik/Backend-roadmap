import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { bracketRun } from '../traces/brackets.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.bracketStack;

/** Checking a string of brackets with a stack (lecture 56): an opening bracket is pushed, a closing bracket must close the one on top, and nothing may be left open at the end. */
export function mount(body) {
  let preset = T.presets[0];
  let run = bracketRun(preset.text);
  let chars = null;
  let stack = null;
  let pushesEl = null;
  let popsEl = null;
  let deepEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    chars = cellRow([...preset.text], { label: T.string });
    stack = cellRow(Array.from({ length: preset.text.length }, () => T.empty), { label: T.stack });
    pushesEl = h('b', { class: 'ar__n' });
    popsEl = h('b', { class: 'ar__n' });
    deepEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.string), chars.el,
      h('p', { class: 'fl__legend' }, T.stack), stack.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('done', T.zones.done)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pushes), pushesEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pops), popsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.deepest), deepEl))));
  }

  const stepper = createStepper(body, {
    label: 'Checking a string of brackets with a stack', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const bad = step.kind === 'wrong' || step.kind === 'stray';
      chars.mark((i) => (i === step.i ? (bad ? 'dim' : 'now') : i < step.i ? 'done' : ''));
      chars.pointers({ here: step.i });
      for (let i = 0; i < preset.text.length; i++) stack.value(i, step.stack[i] ?? T.empty);
      stack.mark((i) => (i < step.stack.length ? (i === step.stack.length - 1 ? 'now' : 'done') : ''));
      stack.pointers(step.stack.length ? { top: step.stack.length - 1 } : {});
      pushesEl.textContent = String(step.pushes);
      popsEl.textContent = String(step.pops);
      deepEl.textContent = String(step.deepest);
    },
    caption(s) {
      const step = run.steps[s];
      return T[step.kind]({ text: preset.text, ch: step.ch, opener: step.opener, stack: step.stack, i: step.i, deepest: step.deepest });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = bracketRun(preset.text);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
