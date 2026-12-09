import { h } from '../dom.js';
import { PLAY_COMPLEXITY } from '../../../config/play-complexity.js';
import { num } from '../format.js';
import { termShares } from '../traces/complexity.js';

export const SHEET = 'complexity';
const T = PLAY_COMPLEXITY.terms;
const MAX_POSITION = 60; // the slider runs along the exponent: position 30 is n = 10^3
const nAt = (position) => Math.max(1, Math.round(10 ** (position / 10)));
const positionOf = (n) => Math.round(Math.log10(n) * 10);

/** How much of the work of 3n² + 5n + 7 is the biggest term, for any n (lecture 7): the others shrink to nothing, which is why Big-O drops them. */
export function mount(body) {
  let position = positionOf(10); // the lecture starts at n = 10, where all three terms still show
  const slider = h('input', { type: 'range', class: 'lec-step__range', min: '0', max: String(MAX_POSITION), step: '1', value: String(position), 'aria-label': T.size });
  const output = h('output', { class: 'wb__n' });
  const presets = T.presets.map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => set(positionOf(n)) }, num(n)));
  const line = h('p', { class: 'wb__line', 'aria-live': 'polite' });
  const segments = T.names.map((_, i) => h('span', { class: `ts__seg ts__seg--${i}` }));
  const bar = h('div', { class: 'ts__bar', role: 'img' }, ...segments);
  const rows = T.names.map((name, i) => {
    const value = h('span', { class: 'ts__value' });
    const share = h('span', { class: 'ts__share' });
    const el = h('div', { class: 'ts__row' }, h('span', { class: `ts__swatch ts__seg--${i}`, 'aria-hidden': 'true' }), h('b', { class: 'ts__name' }, name), h('span', { class: 'ts__note' }, T.notes[i]), value, share);
    return { el, value, share };
  });

  function set(next) {
    position = next;
    slider.value = String(next);
    refresh();
  }

  function refresh() {
    const n = nAt(position);
    const run = termShares(n);
    output.textContent = `n = ${num(n)}`;
    presets.forEach((button, i) => button.setAttribute('aria-pressed', String(nAt(position) === T.presets[i])));
    segments.forEach((segment, i) => { if (i > 0) segment.style.flexBasis = `${run.shares[i]}%`; });
    rows.forEach((row, i) => {
      row.value.textContent = num(run.terms[i]);
      row.share.textContent = `${run.shares[i].toFixed(2)}%`;
      row.el.setAttribute('aria-label', T.row(T.names[i], run.terms[i], run.shares[i]));
    });
    line.textContent = T.line(n, run.total, run.shares[0]);
    bar.setAttribute('aria-label', line.textContent);
  }

  slider.addEventListener('input', () => set(Number(slider.value)));
  body.replaceChildren(h('div', { class: 'ts' },
    h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field wb__size' }, h('span', {}, T.size), h('span', { class: 'wb__slide' }, slider, output)), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.size }, ...presets)),
    h('p', { class: 'ts__heading' }, T.heading),
    bar,
    h('div', { class: 'ts__rows' }, ...rows.map((r) => r.el)),
    line));
  refresh();
  return null;
}
