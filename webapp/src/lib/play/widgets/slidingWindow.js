import { h } from '../dom.js';
import { PLAY_PREFIX } from '../../../config/play-prefix.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { windowRun } from '../traces/prefix.js';

export const SHEET = 'prefix';
const T = PLAY_PREFIX.window;

/** The sum of every window of k items by sliding: add the item that comes in, take away the one that leaves (lecture 12). */
export function mount(body) {
  const values = T.values;
  let k = 3;
  let run = windowRun(values, k);
  let row = null;
  let sumEl = null;
  let leastEl = null;
  let lines;
  let state;

  const buttons = T.sizes.map((size) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(size === k), onClick: () => change(size) }, String(size)));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    row = cellRow(values, { label: T.row });
    sumEl = h('b', { class: 'ar__n' });
    leastEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'sw' }, row.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.sum), sumEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.least), leastEl))));
    const code = ['total = sum(a[:k])', 'best, start = total, 0', 'for i in range(k, len(a)):', '    total += a[i] - a[i-k]', '    if total < best:', '        best = total', '        start = i-k+1'];
    lines = code.map(text => h('div', {}, text));
    state = h('div', { class: 'sw-state' });
    stage.querySelector('.sw').append(h('div', { class: 'sw-code', role: 'group', 'aria-label': 'Python statements executed for this window' }, ...lines), state);
  }

  const stepper = createStepper(body, {
    label: 'Sliding window', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      row.mark((i) => (i >= step.start && i < step.start + k ? 'hit' : ''));
      row.pointers({ ...(step.entering != null ? { in: step.entering } : {}), ...(step.leaving != null ? { out: step.leaving } : {}) });
      sumEl.textContent = String(step.sum);
      const best = Math.min(...run.sums.slice(0, s + 1));
      const first = run.sums.indexOf(best);
      leastEl.textContent = String(best);
      lines.forEach((line, index) => {
        const executed = s === 0 ? index < 2 : index >= 2 && (index <= 4 || first === s);
        line.classList.toggle('sw-active', executed);
      });
      state.textContent = 'k = ' + k + ' · i = ' + (step.entering ?? '—') + ' · start = ' + first +
        (s === 0 ? ' · Initialize' : first === s ? ' · New minimum' : ' · Keep earlier minimum');
    },
    caption(s) {
      const step = run.steps[s];
      if (s === 0) return `${T.start(k, values.length)} ${T.first(0, k - 1, values.slice(0, k), step.sum)}`;
      const text = T.slide(step, k, values[step.entering], values[step.leaving], run.steps[s - 1].sum);
      return text + (s === run.steps.length - 1 ? T.done(k, run.least, values.slice(run.least.start, run.least.start + k)) : '');
    }
  });

  function change(next) {
    k = next;
    run = windowRun(values, k);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.sizes[i] === k)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
