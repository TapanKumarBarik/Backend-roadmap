import { h } from '../dom.js';
import { PLAY_PREFIX } from '../../../config/play-prefix.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { evenPairRun } from '../traces/prefix.js';

export const SHEET = 'prefix';
const T = PLAY_PREFIX.pairs;

/** Counting the subarrays with an even sum by reading the prefix sums one at a time and pairing each with the earlier ones of its parity (lecture 12). */
export function mount(body) {
  const run = evenPairRun(T.values);
  const row = cellRow(run.P, { label: T.row });
  const evensEl = h('b', { class: 'ar__n' });
  const oddsEl = h('b', { class: 'ar__n' });
  const totalEl = h('b', { class: 'ar__n' });

  function build(stage) {
    stage.replaceChildren(h('div', { class: 'pp' },
      h('p', { class: 'ds__label' }, T.row), row.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.evens), evensEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.odds), oddsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.total), totalEl))));
  }

  const stepper = createStepper(body, {
    label: 'Pairing prefixes', unit: T.unit, count: run.steps.length + 1, autoPlayMs: 2000, build,
    render(s) {
      // step 0 has read nothing; step s has read P[0 .. s - 1]
      const step = s > 0 ? run.steps[s - 1] : null;
      const at = s - 1;
      row.mark((k) => (k === at ? 'hit' : step && step.same.includes(k) ? 'range' : k > at ? 'dim' : ''));
      row.pointers(step ? { k: at } : {});
      evensEl.textContent = String(step ? step.evens : 0);
      oddsEl.textContent = String(step ? step.odds : 0);
      totalEl.textContent = String(step ? step.total : 0);
    },
    caption(s) {
      if (s === 0) return T.start;
      if (s === 1) return T.first;
      const step = run.steps[s - 1];
      const text = T.step(step, step.same.map((j) => `a[${j}..${step.k - 1}]`));
      return text + (s === run.steps.length ? T.done(run.evens, run.odds, run.total) : '');
    }
  });
  return () => stepper.stop();
}
