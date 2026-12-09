import { h } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { workFor, formatSteps, formatTime, STEPS_PER_SECOND } from '../traces.js';

const T = PLAY.budget;
const MAX_EXPONENT = 18;
const AXIS = 20; // the bars run from 10⁰ to 10²⁰ steps, on a log scale; a longer one is cut at the edge
const LIMIT = (Math.log10(STEPS_PER_SECOND) / AXIS) * 100;
const barWidth = (steps) => Math.min(100, (Math.log10(Math.max(1, steps)) / AXIS) * 100);

/** The work of each way of solving a problem against the budget of a second (lecture 4): move the size of the input and see which ways still fit. */
export function mount(body) {
  let exponent = 5;
  const output = h('output', { class: 'wb__n' });
  const slider = h('input', { type: 'range', class: 'lec-step__range', min: '1', max: String(MAX_EXPONENT), step: '1', value: String(exponent), 'aria-label': T.size });
  const presets = T.presets.map(({ e, label }) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => set(e) }, label));
  const line = h('p', { class: 'wb__line', 'aria-live': 'polite' });

  const rows = workFor(10 ** 5).map(({ key, label }) => {
    const bar = h('span', { class: 'wb__bar' });
    const numbers = h('span', { class: 'wb__num' });
    const flag = h('span', { class: 'wb__flag' });
    const el = h('div', { class: 'wb__row', 'data-way': key },
      h('span', { class: 'wb__name' }, h('b', {}, label), h('small', {}, T.ways[key])),
      h('span', { class: 'wb__track' }, bar),
      numbers, flag);
    return { el, bar, numbers, flag };
  });

  function set(next) {
    exponent = next;
    slider.value = String(next);
    refresh();
  }

  function refresh() {
    const n = 10 ** exponent;
    output.textContent = `n = ${formatSteps(n)}`;
    presets.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].e === exponent)));
    const work = workFor(n);
    work.forEach((w, i) => {
      const row = rows[i];
      row.bar.style.width = `${barWidth(w.steps).toFixed(1)}%`;
      row.numbers.textContent = `${formatSteps(w.steps)} steps · ${formatTime(w.seconds)}`;
      row.flag.textContent = w.fits ? T.fits : T.slow;
      row.el.classList.toggle('is-fit', w.fits);
      row.el.classList.toggle('is-slow', !w.fits);
      row.el.setAttribute('aria-label', T.row(w.label, T.ways[w.key], formatSteps(w.steps), formatTime(w.seconds), w.fits));
    });
    const byKey = Object.fromEntries(work.map((w) => [w.key, w]));
    line.textContent = T.line(formatSteps(n), formatTime(byKey.n.seconds), formatTime(byKey.sqrt.seconds));
  }

  slider.addEventListener('input', () => set(Number(slider.value)));
  body.replaceChildren(h('div', { class: 'wb', style: `--wb-limit:${LIMIT}%` },
    h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field wb__size' }, h('span', {}, T.size), h('span', { class: 'wb__slide' }, slider, output)), h('div', { class: 'lec-seg', role: 'group' }, ...presets)),
    h('p', { class: 'wb__speed' }, T.speed),
    h('div', { class: 'wb__chart' }, ...rows.map((r) => r.el), h('p', { class: 'wb__axis' }, h('span', {}, T.axis), h('span', { class: 'wb__limit-label' }, T.limit))),
    line));
  refresh();
  return null;
}
