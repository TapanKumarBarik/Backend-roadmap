import { h } from '../dom.js';
import { PLAY_COMPLEXITY } from '../../../config/play-complexity.js';
import { numberControls, markPresets } from '../controls.js';
import { num } from '../format.js';
import { createStepper } from '../stepper.js';
import { halvingRun } from '../traces/complexity.js';

export const SHEET = 'complexity';
const T = PLAY_COMPLEXITY.halving;

/** Halving n until it reaches 1, one halving at a time (lecture 7): the number of halvings is the logarithm. */
export function mount(body) {
  let n = 1000;
  let run = halvingRun(n);
  let big = null;
  let bar = null;
  let chips = [];

  const controls = numberControls(T.number, T.max, 1, n, T.presets, T.tryThese, (next) => change(next), num);
  body.replaceChildren(controls.el);

  function build(stage) {
    big = h('p', { class: 'hv__now' });
    bar = h('span', { class: 'hv__bar' });
    chips = run.values.map((value) => h('span', { class: 'hv__chip' }, num(value)));
    stage.replaceChildren(h('div', { class: 'hv' }, big, h('span', { class: 'hv__track', 'aria-hidden': 'true' }, bar), h('p', { class: 'ds__label' }, T.history), h('div', { class: 'hv__chips' }, ...chips)));
  }

  const stepper = createStepper(body, {
    label: 'Halving down to 1', unit: T.unit, count: run.values.length, autoPlayMs: 900, build,
    render(i) {
      const value = run.values[i];
      big.textContent = num(value);
      bar.style.width = `${Math.max(0.6, (value / n) * 100)}%`;
      chips.forEach((chip, j) => { chip.hidden = j > i; chip.classList.toggle('is-now', j === i); });
    },
    caption(i) {
      if (i === 0) return T.start(n);
      return T.step(i, run.values[i - 1], run.values[i]) + (i === run.values.length - 1 ? T.done(n, run.halvings, run.log2) : '');
    }
  });
  markPresets(controls, T.presets, n);

  function change(next) {
    n = next;
    run = halvingRun(n);
    markPresets(controls, T.presets, n);
    build(stepper.stage);
    stepper.setCount(run.values.length, 0);
  }
  return () => stepper.stop();
}
