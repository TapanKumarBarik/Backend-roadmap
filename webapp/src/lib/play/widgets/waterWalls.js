import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { waterRun } from '../traces/pointers.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.water;

/** Container With Most Water: two pointers on the outer walls, and the shorter wall is given up at every look (lecture 48). */
export function mount(body) {
  let preset = T.presets[0];
  let run = waterRun(preset.heights);
  let row = null;
  let areaEl = null;
  let bestEl = null;
  let looksEl = null;

  const listButtons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseList), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseList }, ...listButtons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(preset.heights, { label: T.row });
    areaEl = h('b', { class: 'ar__n' });
    bestEl = h('b', { class: 'ar__n' });
    looksEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, row.el,
      h('p', { class: 'fl__legend' }, key('range', T.zones.range), key('now', T.zones.now), key('dim', T.zones.out)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.area), areaEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.best), bestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), looksEl))));
  }

  const stepper = createStepper(body, {
    label: 'Two pointers on the walls of a container', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(s) {
      const step = run.steps[s];
      const look = step.kind === 'look' ? step : null;
      const l = look ? look.nextLeft : step.left;
      const r = look ? look.nextRight : step.right;
      row.mark((k) => {
        if (look && (k === look.left || k === look.right)) return 'now';
        return k >= l && k <= r ? 'range' : 'dim';
      });
      row.pointers(step.kind === 'done' ? {} : look ? { L: look.left, R: look.right } : { L: step.left, R: step.right });
      areaEl.textContent = look ? String(look.area) : '–';
      bestEl.textContent = String(step.best);
      looksEl.textContent = String(step.looks);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start({ n: preset.heights.length });
      if (step.kind === 'look') return T.look({ ...step, a: preset.heights[step.left], b: preset.heights[step.right] });
      return T.done(step);
    }
  });

  function press() {
    listButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset)));
  }

  function change(next) {
    preset = next;
    run = waterRun(preset.heights);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
