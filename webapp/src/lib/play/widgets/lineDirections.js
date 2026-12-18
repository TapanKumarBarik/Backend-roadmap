import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { lineRun } from '../traces/lines.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.lineDirections;
const SIZE = 6;
const runOf = (item) => lineRun(/** @type {Array<[number, number]>} */ (item.points));

/** Points on same line: for each anchor point the direction to the later points, in lowest terms and turned one way, is the key of a table of counts (lecture 50). */
export function mount(body) {
  let preset = T.presets[0];
  let run = runOf(preset);
  let grid = null;
  let tableEl = null;
  let bestEl = null;
  let looksEl = null;
  let slowEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);
  const at = (p) => ({ r: SIZE - 1 - p[1], c: p[0] });

  function build(stage) {
    // y grows upwards, so the top row is y = SIZE - 1
    grid = cellGrid(Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => '·')), {
      label: T.grid, compact: true, rowLabels: Array.from({ length: SIZE }, (_, r) => String(SIZE - 1 - r)) });
    preset.points.forEach((p) => { const { r, c } = at(p); grid.value(r, c, '●'); });
    tableEl = h('p', { class: 'fl__legend' });
    bestEl = h('b', { class: 'ar__n' });
    looksEl = h('b', { class: 'ar__n' });
    slowEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, grid.el, tableEl,
      h('p', { class: 'fl__legend' }, key('now', T.zones.anchor), key('hit', T.zones.other), key('range', T.zones.same), key('dim', T.zones.rest)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.best), bestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), looksEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.slow), slowEl))));
  }

  const stepper = createStepper(body, {
    label: 'Directions from a point to the others', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      const where = new Map();
      preset.points.forEach((p, k) => { const { r, c } = at(p); where.set(`${r},${c}`, k); });
      const state = (r, c) => {
        const k = where.get(`${r},${c}`);
        if (k === undefined || step.kind !== 'look') return k === undefined ? '' : 'dim';
        if (k === step.i) return 'now';
        if (k === step.j) return 'hit';
        return step.same.includes(k) ? 'range' : 'dim';
      };
      grid.mark(state);
      tableEl.textContent = step.kind === 'look' ? T.table(step.table) : '';
      bestEl.textContent = String(step.best);
      looksEl.textContent = String(step.looks);
      slowEl.textContent = String(run.slow);
    },
    caption(s) {
      const step = run.steps[s];
      const base = { n: preset.points.length };
      if (step.kind === 'start') return T.start({ ...base, ...step });
      if (step.kind === 'done') return T.done({ ...base, ...step });
      return T.look({ ...base, ...step, a: preset.points[step.i], b: preset.points[step.j] });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = runOf(preset);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
