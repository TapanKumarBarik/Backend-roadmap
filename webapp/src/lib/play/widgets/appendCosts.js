import { h, s } from '../dom.js';
import { PLAY_COMPLEXITY } from '../../../config/play-complexity.js';
import { num } from '../format.js';
import { createStepper } from '../stepper.js';
import { appendRun } from '../traces/complexity.js';

export const SHEET = 'complexity';
const T = PLAY_COMPLEXITY.appends;
const COLUMN = 6; // a column of the chart is 6 units wide: 4 for the bar, 2 of air
const HEIGHT = 100;

/** The cost of each append to a growing list, one append at a time (lecture 8): a block that doubles makes the expensive ones rare enough to average out. */
export function mount(body) {
  const n = T.n;
  let kind = 'double';
  let run = appendRun(n, kind);
  let totals = cumulative();
  let bars = [];
  let readout = null;

  function cumulative() {
    let total = 0;
    return run.costs.map((cost) => (total += cost));
  }

  const buttons = T.kinds.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(k.key === kind), onClick: () => change(k.key) }, k.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    // every column is one append: a short stub for the write, and the moves of a full block stacked on it. Both kinds share the scale (0 to n), so they compare.
    bars = run.costs.map((cost, i) => {
      const height = Math.max(2, ((1 + cost) / (n + 1)) * HEIGHT);
      return s('rect', { class: 'ap__bar', x: i * COLUMN, y: HEIGHT - height, width: COLUMN - 2, height });
    });
    readout = h('p', { class: 'ap__readout' });
    stage.replaceChildren(h('div', { class: 'ap' },
      h('p', { class: 'ds__label' }, T.axis),
      s('svg', { class: 'ap__chart', viewBox: `0 0 ${n * COLUMN} ${HEIGHT}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': T.axis }, ...bars),
      readout));
  }

  const stepper = createStepper(body, {
    label: 'The cost of each append', unit: T.unit, count: n + 1, autoPlayMs: 120, build,
    render(i) {
      bars.forEach((bar, j) => {
        bar.classList.toggle('is-shown', j < i);
        bar.classList.toggle('is-now', j === i - 1);
        bar.classList.toggle('is-move', run.costs[j] > 0);
      });
      readout.textContent = i === 0 ? '' : `${num(totals[i - 1])} moves · ${T.average} ${(totals[i - 1] / i).toFixed(2)}`;
    },
    caption(i) {
      if (i === 0) return T.start;
      const text = T.step(i, run.costs[i - 1], run.capacities[i - 1], totals[i - 1], totals[i - 1] / i);
      return text + (i === n ? T.done(n, kind, run.moves, run.perAppend) : '');
    }
  });

  function change(next) {
    kind = next;
    run = appendRun(n, kind);
    totals = cumulative();
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.kinds[i].key === kind)));
    build(stepper.stage);
    stepper.setCount(n + 1, 0);
  }
  return () => stepper.stop();
}
