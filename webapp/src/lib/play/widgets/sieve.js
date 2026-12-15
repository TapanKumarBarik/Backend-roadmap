import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { sieveSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.sieve;

/** A long list in a sentence: the first six, and the last. */
const list = (xs) => (xs.length > 8 ? `${xs.slice(0, 6).join(', ')}, …, ${xs[xs.length - 1]}` : xs.join(', '));

/** The numbers 1 to n, ten to a row (n is 30, 50 or 100). */
const rowsOf = (n) => Array.from({ length: n / 10 }, (_, r) => Array.from({ length: 10 }, (_, c) => r * 10 + c + 1));

/** The sieve of Eratosthenes: take the next number that is not crossed out, cross out its multiples from p × p on, and stop when p × p is more than n (lecture 36). */
export function mount(body) {
  let choice = 0;
  let n = T.presets[choice];
  let run = sieveSteps(n);
  let grid = drawGrid();
  const crossingsEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, String(preset)));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function drawGrid() {
    const rows = rowsOf(n);
    return cellGrid(rows, { label: T.grid, compact: true, rowLabels: rows.map(() => ''), colLabels: rows[0].map(() => '') });
  }

  function build(stage) {
    grid = drawGrid();
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.grid), grid.el,
      h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.crossings), crossingsEl))));
  }

  const stepper = createStepper(body, {
    label: 'The sieve of Eratosthenes', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      // what the earlier rounds crossed out (faded), the primes they took (outlined), what this round crosses out (solid) and the prime it is for (lit)
      const crossed = new Set();
      const taken = new Set();
      for (let k = 1; k < i; k++) {
        run.steps[k].newly.forEach((x) => crossed.add(x));
        taken.add(/** @type {number} */ (run.steps[k].p));
      }
      const now = new Set(step.newly);
      const standing = step.primes ? new Set(step.primes) : null;
      grid.mark((r, c) => {
        const x = r * 10 + c + 1;
        if (x === 1) return 'dim';
        if (standing) return standing.has(x) ? 'range' : 'dim';
        if (x === step.p) return 'now';
        if (now.has(x)) return 'hit';
        if (crossed.has(x)) return 'dim';
        return taken.has(x) ? 'range' : '';
      });
      crossingsEl.textContent = String(step.visited);
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(n);
      if (step.primes) return T.done(n, Math.floor(Math.sqrt(n)) + 1, run);
      return T.step(step, list);
    }
  });

  function change(next) {
    choice = next;
    n = T.presets[choice];
    run = sieveSteps(n);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
