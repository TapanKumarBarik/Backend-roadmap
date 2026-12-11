import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { grayBuild } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.gray;
const PRESETS = [2, 3, 4];

/** The Gray code of n bits, built level by level: the list of the level before, the same list backwards, then a leading 0 on the first half and a leading 1 on the second (lecture 23). */
export function mount(body) {
  let n = 3;
  let run = grayBuild(n);
  let listEl = null;
  let countEl = null;
  let changedEl = null;

  const controls = numberControls(T.n, 4, 1, n, PRESETS, T.tryN, (next) => { n = next; change(); });
  body.replaceChildren(controls.el);

  const key = (state, words) => h('span', { class: 'rs__key' }, h('i', { class: `rs__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    listEl = h('ul', { class: 'rs__codes', 'aria-label': T.listLabel });
    countEl = h('b', { class: 'ar__n' });
    changedEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'rs' },
      h('p', { class: 'rs__label' }, T.listLabel), listEl,
      h('p', { class: 'rs__legend' }, key('old', T.key.old), key('mirror', T.key.mirror), key('seam', T.key.seam)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.count), countEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.changed), changedEl))));
  }

  const stepper = createStepper(body, {
    label: 'Building a Gray code by reflecting', unit: T.unit, count: run.steps.length, autoPlayMs: 1600, build,
    render(s) {
      const step = run.steps[s];
      const split = step.kind === 'copy' || step.kind === 'start' ? Infinity : step.split;
      const items = step.list.map((value, i) => {
        const text = step.width === 0 ? T.none : value.toString(2).padStart(step.width, '0');
        const seam = (step.kind === 'reflect' || step.kind === 'prefix') && (i === split - 1 || i === split);
        const state = seam ? 'seam' : i < split ? 'old' : 'mirror';
        // after the prefix step the leading bit is the new one, so it is drawn apart
        const inner = step.kind === 'prefix' ? [h('b', { class: 'rs__top' }, text[0]), text.slice(1)] : [text];
        return h('li', { class: `rs__code is-${state}` }, ...inner);
      });
      listEl.replaceChildren(...items);
      countEl.textContent = String(step.list.length);
      changedEl.textContent = String(step.changed);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(run.n);
      return T[step.kind](step);
    }
  });

  function change() {
    run = grayBuild(n);
    markPresets(controls, PRESETS, n);
    controls.input.value = String(n);
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  markPresets(controls, PRESETS, n);
  return () => stepper.stop();
}
