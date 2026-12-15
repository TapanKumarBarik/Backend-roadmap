import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { grayXorSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.grayXor;

/** The Gray code of i as i ^ (i >> 1), one i at a time, with the single bit that changed since the code before it (lecture 41). */
export function mount(body) {
  let choice = 0;
  let width = T.presets[choice];
  let run = grayXorSteps(width);
  let grid = drawGrid();
  const codeEl = h('b', { class: 'ar__n' });
  const bitEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, `${preset} bits`));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const bitsOf = (value) => Array.from({ length: width }, (_, k) => (value >> (width - 1 - k)) & 1);

  function drawGrid() {
    const columns = Array.from({ length: width }, (_, k) => String(width - 1 - k));
    return cellGrid([new Array(width).fill(0), new Array(width).fill(0), new Array(width).fill(0)], { label: T.grid, compact: true, rowLabels: T.rows, colLabels: columns });
  }

  function build(stage) {
    grid = drawGrid();
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.grid), grid.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.code), codeEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.changed), bitEl))));
  }

  const stepper = createStepper(body, {
    label: 'The Gray code as i XOR i shifted right', unit: T.unit, count: run.steps.length + 1, autoPlayMs: 1400, build,
    render(i) {
      const step = run.steps[Math.max(0, i - 1)];
      const shown = i === 0 ? { i: 0, shifted: 0, gray: 0, bit: null } : step;
      [shown.i, shown.shifted, shown.gray].forEach((value, r) => bitsOf(value).forEach((bit, k) => grid.value(r, k, bit)));
      // the bit that changed since the code before it is lit in the gray row
      grid.mark((r, k) => (r === 2 && i > 0 && shown.bit !== null && k === width - 1 - shown.bit ? 'hit' : r === 2 && i > 0 ? 'range' : ''));
      grid.point({ col: i > 0 && shown.bit !== null ? width - 1 - shown.bit : null });
      codeEl.textContent = i === 0 ? '–' : String(shown.gray);
      bitEl.textContent = i === 0 || shown.bit === null ? '–' : String(shown.bit);
    },
    caption(i) {
      if (i === 0) return T.start(width);
      const step = run.steps[i - 1];
      if (i === 1) return T.first;
      return T.step(step, width) + (i === run.steps.length ? T.done(width) : '');
    }
  });

  function change(next) {
    choice = next;
    width = T.presets[choice];
    run = grayXorSteps(width);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length + 1, 0);
  }
  return () => stepper.stop();
}
