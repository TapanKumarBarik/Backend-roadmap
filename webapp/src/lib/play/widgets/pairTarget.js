import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { pairRun } from '../traces/pointers.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.pairTarget;

/** Two pointers, one at each end of a sorted list, finding the pairs that add up to a target (lecture 48). */
export function mount(body) {
  let preset = T.presets[0];
  let target = preset.target;
  let run = pairRun(preset.values, target);
  let row = null;
  let pairsEl = null;
  let looksEl = null;
  let slowEl = null;

  const listButtons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item, item.target) }, item.label));
  const targetBox = numberControls(T.targetLabel, 99, 0, target, T.targets, T.tryLabel, (n) => change(preset, n));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseList), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseList }, ...listButtons))), targetBox.el);

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(preset.values, { label: T.row });
    pairsEl = h('b', { class: 'ar__n' });
    looksEl = h('b', { class: 'ar__n' });
    slowEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, row.el,
      h('p', { class: 'fl__legend' }, key('range', T.zones.range), key('now', T.zones.now), key('hit', T.zones.pair), key('dim', T.zones.out)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pairs), pairsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), looksEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.slow), slowEl))));
  }

  const stepper = createStepper(body, {
    label: 'Two pointers looking for a sum', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      // the places of the pairs found by the steps up to this one
      const taken = new Set();
      for (let k = 1; k <= s; k++) {
        const done = run.steps[k];
        if (done.kind === 'look' && done.outcome === 'hit') { taken.add(done.left); taken.add(done.right); }
      }
      const at = step.kind === 'look' ? step : null;
      const l = step.kind === 'look' ? step.nextLeft : step.left;
      const r = step.kind === 'look' ? step.nextRight : step.right;
      row.mark((k) => {
        if (taken.has(k)) return 'hit';
        if (at && (k === at.left || k === at.right)) return 'now';
        return k >= l && k <= r ? 'range' : 'dim';
      });
      row.pointers(step.kind === 'done' ? {} : { L: l, R: r });
      pairsEl.textContent = String(step.pairs);
      looksEl.textContent = String(step.looks);
      slowEl.textContent = String(run.slow);
    },
    caption(s) {
      const step = run.steps[s];
      const base = { n: preset.values.length, target };
      if (step.kind === 'start') return T.start(base);
      if (step.kind === 'look') return T.look({ ...base, ...step });
      return T.done({ ...base, ...step });
    }
  });

  function press() {
    listButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset)));
    markPresets(targetBox, T.targets, target);
  }

  function change(nextPreset, nextTarget) {
    preset = nextPreset;
    target = nextTarget;
    if (document.activeElement !== targetBox.input) targetBox.input.value = String(target);
    run = pairRun(preset.values, target);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
