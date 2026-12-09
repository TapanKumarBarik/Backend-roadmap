import { h } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { createStepper } from '../stepper.js';
import { subsetMasks } from '../traces.js';

const T = PLAY.subsets;
const SIZES = [2, 3, 4];

/** Every subset of a few items, by counting a mask from 0 to 2ⁿ − 1 (lecture 6): bit i says whether item i is in. */
export function mount(body) {
  let size = 3; // ham, olives, peppers: the lecture's own example
  let masks = subsetMasks(T.items.slice(0, size));
  let bitCells = [];
  let chips = [];
  let chosen = null;

  const buttons = SIZES.map((count) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(count === size), onClick: () => change(count) }, String(count)));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.count), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.count }, ...buttons))));

  function build(stage) {
    const items = T.items.slice(0, size);
    // the highest bit is on the left, as in a written number, so the last item comes first
    bitCells = [...items].reverse().map((name) => {
      const bit = h('span', { class: 'sm__bit', 'aria-hidden': 'true' }, '0');
      return { bit, el: h('span', { class: 'sm__slot' }, bit, h('span', { class: 'sm__name' }, name)) };
    });
    chosen = h('p', { class: 'sm__chosen' });
    chips = masks.map((m) => h('span', { class: 'sm__chip', title: m.chosen.join(', ') || '(none)' }, m.bits));
    stage.replaceChildren(h('div', { class: 'sm' },
      h('div', { class: 'sm__bits', role: 'group', 'aria-label': items.join(', ') }, ...bitCells.map((c) => c.el)),
      chosen,
      h('p', { class: 'ds__label' }, T.all),
      h('div', { class: 'sm__all' }, ...chips)));
  }

  const stepper = createStepper(body, {
    label: 'Every subset, by counting', unit: T.unit, count: masks.length, autoPlayMs: 1100, build,
    render(i) {
      const mask = masks[i];
      bitCells.forEach((c, pos) => {
        const on = mask.bits[pos] === '1';
        c.bit.textContent = mask.bits[pos];
        c.el.classList.toggle('is-on', on);
      });
      chosen.textContent = mask.chosen.length ? mask.chosen.join(' · ') : '∅';
      chips.forEach((chip, j) => { chip.classList.toggle('is-visited', j <= i); chip.classList.toggle('is-now', j === i); });
    },
    caption(i) {
      const mask = masks[i];
      return T.step(mask.bits, mask.mask, mask.chosen) + (i === masks.length - 1 ? T.done(size) : '');
    }
  });

  function change(count) {
    size = count;
    masks = subsetMasks(T.items.slice(0, size));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(SIZES[i] === size)));
    build(stepper.stage);
    stepper.setCount(masks.length, 0);
  }
  return () => stepper.stop();
}
