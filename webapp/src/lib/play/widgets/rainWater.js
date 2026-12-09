import { h } from '../dom.js';
import { PLAY_MATRIX } from '../../../config/play-matrix.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { rainWater } from '../traces/problems.js';

export const SHEET = 'matrix';
const T = PLAY_MATRIX.rain;

/** The water over a row of bars, one bar at a time, from the tallest bar carried in from each end (lecture 14). */
export function mount(body) {
  const heights = T.heights;
  const run = rainWater(heights);
  const top = Math.max(...heights);
  const levels = Array.from({ length: top }, (_, k) => top - k); // the highest row first
  const grid = cellGrid(levels.map(() => heights.map(() => '')), { label: T.grid, rowLabels: levels.map(String), colLabels: heights.map((_, i) => String(i)), compact: true });
  const leftEl = h('b', { class: 'ar__n' });
  const rightEl = h('b', { class: 'ar__n' });
  const waterEl = h('b', { class: 'ar__n' });
  const totalEl = h('b', { class: 'ar__n' });

  function build(stage) {
    stage.replaceChildren(h('div', { class: 'rw' }, h('p', { class: 'ds__label' }, T.grid), grid.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.left), leftEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.right), rightEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.water), waterEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.total), totalEl))));
  }

  const stepper = createStepper(body, {
    label: 'Rain water', unit: T.unit, count: heights.length + 1, autoPlayMs: 1300, build,
    render(s) {
      // step 0 has looked at no bar; step s has worked out bars 0 .. s - 1
      const at = s - 1;
      grid.mark((row, col) => {
        const level = levels[row];
        if (heights[col] >= level) return 'hit';
        return col <= at && heights[col] + run.water[col] >= level ? 'range' : '';
      });
      grid.point({ col: at >= 0 ? at : null });
      const shown = at >= 0;
      leftEl.textContent = shown ? String(run.left[at]) : '—';
      rightEl.textContent = shown ? String(run.right[at]) : '—';
      waterEl.textContent = shown ? String(run.water[at]) : '—';
      totalEl.textContent = String(run.water.slice(0, Math.max(0, s)).reduce((x, y) => x + y, 0));
    },
    caption(s) {
      if (s === 0) return T.start;
      const i = s - 1;
      const total = run.water.slice(0, s).reduce((x, y) => x + y, 0);
      return T.step(i, heights[i], run.left[i], run.right[i], run.water[i], total) + (s === heights.length ? T.done(run.total) : '');
    }
  });
  return () => stepper.stop();
}
