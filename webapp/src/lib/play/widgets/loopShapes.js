import { h } from '../dom.js';
import { PLAY_COMPLEXITY } from '../../../config/play-complexity.js';
import { num } from '../format.js';
import { loopCounts, LOOP_KEYS } from '../traces/complexity.js';

export const SHEET = 'complexity';
const T = PLAY_COMPLEXITY.loops;
const AXIS = 7; // the bars run from 1 to 10⁷ rounds, on a log scale
const barWidth = (rounds) => Math.min(100, (Math.log10(Math.max(1, rounds)) / AXIS) * 100);

/** Six loop shapes, each run for the n the reader picks and checked against its formula (lecture 7), with what happens to the count when n doubles. */
export function mount(body) {
  let n = 1000;
  const output = h('output', { class: 'wb__n' });
  const slider = h('input', { type: 'range', class: 'lec-step__range', min: '10', max: String(T.max), step: '10', value: String(n), 'aria-label': T.size });
  const presets = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => set(p) }, num(p)));
  const line = h('p', { class: 'wb__line', 'aria-live': 'polite' });

  const rows = LOOP_KEYS.map((key) => {
    const shape = T.shapes[key];
    const bar = h('span', { class: 'wb__bar' });
    const numbers = h('span', { class: 'wb__num' });
    const el = h('div', { class: 'wb__row is-fit', 'data-way': key },
      h('span', { class: 'wb__name' }, h('b', {}, shape.name), h('small', {}, shape.way)),
      h('span', { class: 'wb__track' }, bar),
      numbers, h('span', { class: 'wb__flag' }, shape.big));
    return { key, el, bar, numbers };
  });

  function set(next) {
    n = next;
    slider.value = String(next);
    refresh();
  }

  function refresh() {
    output.textContent = `n = ${num(n)}`;
    presets.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === n)));
    const now = loopCounts(n);
    const doubled = loopCounts(n * 2);
    now.forEach((count, i) => {
      const row = rows[i];
      const ratio = T.ratio(doubled[i].got / Math.max(1, count.got));
      row.bar.style.width = `${barWidth(count.got).toFixed(1)}%`;
      row.numbers.textContent = `${num(count.got)} ${T.rounds} · ${ratio}`;
      row.el.setAttribute('aria-label', T.row(T.shapes[count.key].name, T.shapes[count.key].way, count.got, count.formula, ratio));
    });
    line.textContent = T.line(n);
  }

  slider.addEventListener('input', () => set(Number(slider.value)));
  body.replaceChildren(h('div', { class: 'wb wb--plain' },
    h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field wb__size' }, h('span', {}, T.size), h('span', { class: 'wb__slide' }, slider, output)), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.size }, ...presets)),
    h('div', { class: 'wb__chart' }, ...rows.map((r) => r.el), h('p', { class: 'wb__axis' }, h('span', {}, T.axis), h('span', {}, `${T.rounds} · ${T.growth}`))),
    line));
  refresh();
  return null;
}
