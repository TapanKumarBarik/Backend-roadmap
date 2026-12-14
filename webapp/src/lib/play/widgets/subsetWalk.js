import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { createStepper } from '../stepper.js';
import { subsetWalk } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.walk;
const SIZES = [2, 3, 4];
const ORDERS = /** @type {const} */ (['count', 'gray']);

/** All the masks of n items, in counting order or in Gray order: which items change at each step, the changes so far and the sum (lecture 25). */
export function mount(body) {
  let n = 3;
  /** @type {'count' | 'gray'} */
  let order = 'gray';
  let run = subsetWalk(n, order);
  /** @type {HTMLElement[]} */
  let items = [];
  let maskEl = h('span', { class: 'sw__mask' });
  let changedEl = h('b');
  let totalEl = h('b');
  let sumEl = h('b');
  const meter = (label, value) => h('p', { class: 'ar__meter' }, h('span', {}, label), value);
  const bin = (value) => value.toString(2).padStart(n, '0');

  const sizeButtons = SIZES.map((size) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { n = size; change(); } }, String(size)));
  const orderButtons = ORDERS.map((o) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { order = o; change(); } }, T.orders[o]));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.items), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.items }, ...sizeButtons)),
    h('div', { class: 'lec-field' }, h('span', {}, T.order), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.order }, ...orderButtons))));
  const markControls = () => {
    sizeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(SIZES[i] === n)));
    orderButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(ORDERS[i] === order)));
  };

  function build(stage) {
    items = run.values.map((value, j) => h('span', { class: 'sw__item' }, h('b', {}, T.name(j)), h('small', {}, String(value))));
    maskEl = h('span', { class: 'sw__mask' });
    changedEl = h('b', { class: 'ar__n' });
    totalEl = h('b', { class: 'ar__n' });
    sumEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'rs' },
      h('div', { class: 'sw__items' }, ...items),
      h('p', { class: 'sw__maskrow' }, h('small', {}, 'mask '), maskEl),
      h('div', { class: 'ar__meters' }, meter(T.meters.changed, changedEl), meter(T.meters.total, totalEl), meter(T.meters.sum, sumEl))));
  }

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length, autoPlayMs: 1000, build,
    render(i) {
      const step = run.steps[i];
      items.forEach((el, j) => { el.className = `sw__item${(step.mask >> j) & 1 ? ' is-in' : ''}${step.flipped.includes(j) ? ' is-flip' : ''}`; });
      const digits = bin(step.mask).split('');
      maskEl.replaceChildren(...digits.map((digit, k) => h('i', { class: step.flipped.includes(n - 1 - k) ? 'is-flip' : '' }, digit)));
      changedEl.textContent = i === 0 ? T.none : String(step.flipped.length);
      totalEl.textContent = String(step.flips);
      sumEl.textContent = String(step.sum);
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(run);
      const text = T.move(step, run, bin);
      return i === run.steps.length - 1 ? `${text} ${T.done(run)}` : text;
    }
  });

  function change() {
    run = subsetWalk(n, order);
    markControls();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  markControls();
  return () => stepper.stop();
}
