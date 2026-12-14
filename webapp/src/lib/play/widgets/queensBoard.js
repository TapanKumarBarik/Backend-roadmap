import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { createStepper } from '../stepper.js';
import { queensTrace } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.queens;
const SIZES = [4, 5, 6];

/** The n-queens search one event at a time: a column tried, a queen placed, taken off again, and the dead ends (lecture 28). */
export function mount(body) {
  let n = 4;
  let run = queensTrace(n);
  /** @type {HTMLElement[][]} */
  let cells = [];
  let callsEl = h('b');
  let placedEl = h('b');
  let solutionsEl = h('b');
  const meter = (label, value) => h('p', { class: 'ar__meter' }, h('span', {}, label), value);

  const sizeButtons = SIZES.map((size) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { n = size; change(); } }, `${size} × ${size}`));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.size), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.size }, ...sizeButtons))));
  const mark = () => sizeButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(SIZES[k] === n)));

  function build(stage) {
    cells = Array.from({ length: n }, () => Array.from({ length: n }, () => h('span', { class: 'qb__cell' })));
    const board = h('div', { class: 'qb__board', role: 'group', 'aria-label': `${n} by ${n} board` }, ...cells.flat());
    board.style.setProperty('--n', String(n));
    callsEl = h('b', { class: 'ar__n' });
    placedEl = h('b', { class: 'ar__n' });
    solutionsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'rs' }, board,
      h('div', { class: 'ar__meters' }, meter(T.meters.calls, callsEl), meter(T.meters.placed, placedEl), meter(T.meters.solutions, solutionsEl))));
  }

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length, autoPlayMs: 450, build,
    render(i) {
      const step = run.steps[i];
      cells.forEach((line, r) => line.forEach((cell, c) => {
        const queen = step.queens[r] === c;
        const tried = step.kind === 'try' && r === step.row && c === step.col;
        const attacker = step.kind === 'try' && step.clash && r === step.clash[0] && c === step.clash[1];
        const classes = ['qb__cell', (r + c) % 2 ? 'is-dark' : '', queen ? 'is-queen' : '', queen && step.kind === 'solution' ? 'is-solution' : '',
          tried ? (step.clash ? 'is-clash' : 'is-try') : '', attacker ? 'is-attacker' : '', step.kind === 'dead' && r === step.row ? 'is-dead' : ''];
        cell.className = classes.filter(Boolean).join(' ');
        cell.textContent = queen ? 'Q' : (tried ? (step.clash ? '×' : '?') : '');
      }));
      callsEl.textContent = String(step.calls);
      placedEl.textContent = String(step.queens.length);
      solutionsEl.textContent = String(step.solutions);
    },
    caption(i) {
      const step = run.steps[i];
      if (step.kind === 'start') return T.start(n);
      if (i === run.steps.length - 1) return T.last(step, run);
      return step.kind === 'try' ? (step.clash ? T.clash(step) : T.safe(step)) : T[step.kind](step, n);
    }
  });

  function change() {
    run = queensTrace(n);
    mark();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  mark();
  return () => stepper.stop();
}
