import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { bitCycleSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.bitCycles;
const COLUMNS = Array.from({ length: T.width }, (_, k) => String(T.width - 1 - k));

/** The 1 bits of the numbers 0 to A, counted one bit position at a time from the cycle of its column (lecture 39). */
export function mount(body) {
  let choice = 0;
  let a = T.presets[choice];
  let run = bitCycleSteps(a, T.width);
  let grid = drawGrid();
  const onesEl = h('b', { class: 'ar__n' });
  const totalEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, `A = ${preset}`));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function drawGrid() {
    const rows = Array.from({ length: a + 1 }, (_, x) => Array.from({ length: T.width }, (_, k) => (x >> (T.width - 1 - k)) & 1));
    return cellGrid(rows, { label: T.grid, compact: true, rowLabels: rows.map((_, x) => String(x)), colLabels: COLUMNS });
  }

  function build(stage) {
    grid = drawGrid();
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.grid), grid.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.ones), onesEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.total), totalEl))));
  }

  const stepper = createStepper(body, {
    label: 'The 1 bits of 0 to A, one bit position at a time', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      // the column being counted is lit: its 1s solid and its 0s outlined; the columns already counted are faded
      const column = step.bit === null ? -1 : T.width - 1 - step.bit;
      grid.mark((x, k) => {
        if (step.bit === null) return '';
        if (k === column) return (x >> step.bit) & 1 ? 'hit' : 'range';
        return k > column ? 'dim' : '';
      });
      grid.point({ col: column < 0 ? null : column });
      onesEl.textContent = step.bit === null ? '–' : String(step.ones);
      totalEl.textContent = String(step.total);
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(a);
      return T.step(step, a) + (i === run.steps.length - 1 ? T.done(run.total) : '');
    }
  });

  function change(next) {
    choice = next;
    a = T.presets[choice];
    run = bitCycleSteps(a, T.width);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
