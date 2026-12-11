import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { numberControls, markPresets } from '../controls.js';
import { fibCalls } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.repeats;
const fmt = (n) => n.toLocaleString('en-US');

/** How many calls plain recursive Fibonacci makes for n, how often each value is asked for, and how many calls it takes when each answer is written down (lecture 22). */
export function mount(body) {
  let n = 10;
  const meters = {};
  const meter = (key) => { meters[key] = h('b', { class: 'ar__n' }); return h('p', { class: 'ar__meter' }, h('span', {}, T.meters[key]), meters[key]); };
  const chips = h('div', { class: 'rs__chips' });
  const note = h('p', { class: 'rs__note', 'aria-live': 'polite' });
  const controls = numberControls(T.n, 30, 0, n, T.presets, T.tryN, (next) => { n = next; draw(); });
  body.replaceChildren(controls.el, h('div', { class: 'rs' },
    h('div', { class: 'ar__meters' }, meter('value'), meter('plain'), meter('memo'), meter('ratio')),
    h('p', { class: 'rs__label' }, T.chipsLabel), chips, note));

  function draw() {
    const run = fibCalls(n);
    meters.value.textContent = fmt(run.value);
    meters.plain.textContent = fmt(run.plain);
    meters.memo.textContent = fmt(run.memo);
    meters.ratio.textContent = T.ratio(run);
    chips.replaceChildren(...(n <= 12
      ? run.asked.map((count, k) => ({ k, count })).filter((c) => c.count > 0).reverse().map(({ k, count }) => h('span', { class: `rs__chip${count > 1 ? ' is-hit' : ''}` }, T.chip(k, count)))
      : [h('span', { class: 'ar__none' }, T.tooMany)]));
    note.textContent = T.summary(n, run);
    markPresets(controls, T.presets, n);
  }
  draw();
  return () => {};
}
