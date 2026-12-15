import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { longDivisionSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.longDivision;

/** How many bits the answer of a / b can have. */
const widthOf = (a, b) => Math.max(1, (32 - Math.clz32(a)) - (32 - Math.clz32(b)) + 1);

/** Binary long division: the pieces b × 2^k from the biggest to the smallest, taken away when they fit (lecture 39). */
export function mount(body) {
  let choice = 0;
  let [a, b] = T.presets[choice];
  let width = widthOf(a, b);
  let run = longDivisionSteps(a, b, width);
  let grid = drawGrid();
  const leftEl = h('b', { class: 'ar__n' });
  const pieceEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map(([x, y], i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, `${x} ÷ ${y}`));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function drawGrid() {
    return cellGrid([new Array(width).fill(0)], { label: T.grid, compact: true, rowLabels: ['answer'], colLabels: Array.from({ length: width }, (_, k) => String(width - 1 - k)) });
  }

  function build(stage) {
    grid = drawGrid();
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.grid), grid.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.left), leftEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.piece), pieceEl))));
  }

  const stepper = createStepper(body, {
    label: 'Binary long division', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      for (let k = 0; k < width; k++) {
        const bit = width - 1 - k; // the bit position shown in column k
        const decided = i > 0 && bit >= (step.k ?? width);
        grid.value(0, k, decided && (step.quotient >> bit) & 1 ? 1 : 0);
      }
      // the bit being decided is lit; the bits already decided are solid when they are 1 and outlined when 0
      grid.mark((_, k) => {
        const bit = width - 1 - k;
        if (i === 0) return '';
        if (bit === step.k) return step.fits ? 'hit' : 'now';
        return bit > step.k ? ((step.quotient >> bit) & 1 ? 'range' : 'dim') : '';
      });
      grid.point({ col: step.k === null ? null : width - 1 - step.k });
      leftEl.textContent = String(step.rest);
      pieceEl.textContent = step.k === null ? '–' : String(step.piece);
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(a, b);
      return T.step(step, b) + (i === run.steps.length - 1 ? T.done(a, b, run) : '');
    }
  });

  function change(next) {
    choice = next;
    [a, b] = T.presets[choice];
    width = widthOf(a, b);
    run = longDivisionSteps(a, b, width);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
