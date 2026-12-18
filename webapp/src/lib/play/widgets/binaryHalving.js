import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { halvingRun, HALVING_MODES } from '../traces/searching.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.halving;

/** A binary search of a sorted list, one look at a time: is the target here, or where is the first place not smaller or bigger than it (lecture 45). */
export function mount(body) {
  let preset = T.presets[0];
  /** @type {'find' | 'first' | 'bigger'} */
  let mode = 'find';
  let target = preset.target;
  let run = halvingRun(preset.values, target, mode);
  let row = null;
  let loopsEl = null;
  let leftEl = null;
  let scanEl = null;

  const listButtons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item, mode, item.target) }, item.label));
  const modeButtons = HALVING_MODES.map((name) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(preset, name, target) }, T.modes[name]));
  const targetBox = numberControls(T.targetLabel, 99, -9, target, T.targets, T.tryLabel, (n) => change(preset, mode, n));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseList), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseList }, ...listButtons)),
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseMode), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseMode }, ...modeButtons))), targetBox.el);

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(preset.values, { label: T.row });
    loopsEl = h('b', { class: 'ar__n' });
    leftEl = h('b', { class: 'ar__n' });
    scanEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, row.el,
      h('p', { class: 'fl__legend' }, key('range', T.zones.range), key('now', T.zones.now), key('dim', T.zones.out)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), loopsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.left), leftEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.scan), scanEl))));
  }

  const n = () => preset.values.length;
  /** The last place that is still possible: both ends are included when asking "is it here?", and `hi` is one past the end for the other two questions. */
  const last = (hi) => (mode === 'find' ? hi : hi - 1);

  const stepper = createStepper(body, {
    label: 'Halving a sorted list', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      const done = step.kind === 'done';
      const found = done && (mode === 'find' ? run.result : run.result < n()) ? run.result : -1;
      row.mark((k) => {
        if (done) return k === found ? 'hit' : 'dim';
        if (step.kind === 'look' && k === step.mid) return 'now';
        return k >= step.lo && k <= last(step.hi) ? 'range' : 'dim';
      });
      row.pointers(done ? (found >= 0 ? { answer: found } : {}) : step.kind === 'look' ? { lo: step.lo, mid: step.mid, hi: step.hi } : { lo: step.lo, hi: step.hi });
      loopsEl.textContent = String(step.looks);
      leftEl.textContent = String(done ? 0 : Math.max(0, last(step.hi) - step.lo + 1));
      scanEl.textContent = done ? String(run.scan) : '–';
    },
    caption(s) {
      const step = run.steps[s];
      const base = { mode, target, n: n() };
      if (step.kind === 'start') return T.start(base);
      if (step.kind === 'look') return T.look({ ...base, ...step });
      return T.done({ ...base, ...step, scan: run.scan });
    }
  });

  function press() {
    listButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset)));
    modeButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(HALVING_MODES[k] === mode)));
    markPresets(targetBox, T.targets, target);
  }

  function change(nextPreset, nextMode, nextTarget) {
    preset = nextPreset;
    mode = nextMode;
    target = nextTarget;
    if (document.activeElement !== targetBox.input) targetBox.input.value = String(target);
    run = halvingRun(preset.values, target, mode);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
