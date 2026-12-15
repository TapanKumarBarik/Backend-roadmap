import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { spfFactorSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.spfFactor;
const TENS = Array.from({ length: 10 }, (_, r) => String(r * 10));
const UNITS = Array.from({ length: 10 }, (_, c) => String(c));

/** Factorizing a number by reading its smallest prime factor from the table, dividing it out and reading again (lecture 36). */
export function mount(body) {
  let choice = 0;
  let x = T.presets[choice];
  let run = spfFactorSteps(x, 99);
  let grid = drawGrid();
  const restEl = h('b', { class: 'ar__n' });
  const foundEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, String(preset)));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function drawGrid() {
    const rows = Array.from({ length: 10 }, (_, r) => Array.from({ length: 10 }, (_, c) => (run.spf[r * 10 + c] || '–')));
    return cellGrid(rows, { label: T.grid, compact: true, rowLabels: TENS, colLabels: UNITS });
  }

  function build(stage) {
    grid = drawGrid();
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.grid), grid.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.rest), restEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.found), foundEl))));
  }

  const stepper = createStepper(body, {
    label: 'Factorizing with the smallest prime factor table', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      // the number to read is lit, the numbers read before it are solid
      const read = new Set(run.steps.slice(1, i).map((s) => s.x));
      grid.mark((r, c) => {
        const at = r * 10 + c;
        if (i === 0) return at === x ? 'hit' : '';
        return at === step.x ? 'now' : read.has(at) ? 'done' : '';
      });
      grid.point({ row: Math.floor(step.x / 10), col: step.x % 10 });
      restEl.textContent = String(step.rest);
      foundEl.textContent = step.found.length ? step.found.join(' × ') : '–';
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(x);
      return T.step(step) + (i === run.steps.length - 1 ? T.done(x, run) : '');
    }
  });

  function change(next) {
    choice = next;
    x = T.presets[choice];
    run = spfFactorSteps(x, 99);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
