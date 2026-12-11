import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { numberControls, markPresets } from '../controls.js';
import { powerCalls } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.power;
const fmt = (n) => n.toLocaleString('en-US');
// a long chain shows its first six exponents and its last three, with the number left out between them
const HEAD = 6;
const TAIL = 3;

/** How many calls x^n takes one factor at a time, by halving the exponent, and by halving it but asking for the half twice, and the exponents the halving visits (lecture 23). */
export function mount(body) {
  let n = 1000;
  const meters = {};
  const meter = (key) => { meters[key] = h('b', { class: 'ar__n' }); return h('p', { class: 'ar__meter' }, h('span', {}, T.meters[key]), meters[key]); };
  const chips = h('div', { class: 'rs__chips' });
  const note = h('p', { class: 'rs__note', 'aria-live': 'polite' });
  const controls = numberControls(T.n, 1000000000000000, 0, n, T.presets, T.tryN, (next) => { n = next; draw(); }, fmt);
  body.replaceChildren(controls.el, h('div', { class: 'rs' },
    h('div', { class: 'ar__meters' }, meter('peel'), meter('halve'), meter('twice'), meter('ratio')),
    h('p', { class: 'rs__label' }, T.chainLabel), chips, note));

  function draw() {
    const run = powerCalls(n);
    meters.peel.textContent = fmt(run.peel);
    meters.halve.textContent = fmt(run.halve);
    meters.twice.textContent = fmt(run.twice);
    meters.ratio.textContent = T.ratio(run);
    const chip = (c) => h('span', { class: `rs__chip${c.odd ? ' is-hit' : ''}` }, T.chip(c.n));
    const long = run.chain.length > HEAD + TAIL + 2;
    chips.replaceChildren(...(long
      ? [...run.chain.slice(0, HEAD).map(chip), h('span', { class: 'ar__none' }, T.more(run.chain.length - HEAD - TAIL)), ...run.chain.slice(-TAIL).map(chip)]
      : run.chain.map(chip)));
    note.textContent = T.summary(run);
    markPresets(controls, T.presets, n);
  }
  draw();
  return () => {};
}
