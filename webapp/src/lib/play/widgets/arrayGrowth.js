import { h } from '../dom.js';
import { PLAY_ARRAYS } from '../../../config/play-arrays.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { growthRun } from '../traces/arrays.js';

export const SHEET = 'arrays';
const T = PLAY_ARRAYS.growth;

/** A dynamic array taking appends one at a time (lecture 9): when the block is full a block twice as big is made and every item is copied across. */
export function mount(body) {
  const run = growthRun(T.values);
  const capacities = [...new Set(run.map((step) => step.capacity))]; // 1, 2, 4, 8, 16: one row of cells for each block size there ever is
  const blocks = new Map();
  let meter = null;

  function build(stage) {
    const parts = capacities.map((capacity) => {
      const row = cellRow(new Array(capacity).fill(''), { label: T.block(capacity) });
      const label = h('p', { class: 'ds__label' });
      const el = h('div', { class: 'ag__block', hidden: true }, label, row.el);
      blocks.set(capacity, { row, label, el });
      return el;
    });
    meter = h('p', { class: 'ag__meter' });
    stage.replaceChildren(h('div', { class: 'ag' }, ...parts, meter));
  }

  function show(capacity, items, label, stateOf) {
    const block = blocks.get(capacity);
    block.el.hidden = false;
    block.label.textContent = label;
    items.forEach((item, i) => block.row.value(i, item ?? ''));
    block.row.mark(stateOf);
  }

  const stepper = createStepper(body, {
    label: 'A dynamic array growing', unit: T.unit, count: run.length + 1, autoPlayMs: 1500, build,
    render(i) {
      blocks.forEach((block) => { block.el.hidden = true; });
      if (i === 0) {
        show(1, [null], T.block(1), () => 'dim');
        meter.textContent = T.meter(0, 1, 0);
        return;
      }
      const step = run[i - 1];
      if (step.old) show(step.capacity / 2, step.old, T.old(step.capacity / 2), () => 'done');
      show(step.capacity, step.block, T.block(step.capacity), (k) => (k === step.size - 1 ? 'hit' : k < step.copied ? 'range' : k >= step.size ? 'dim' : ''));
      meter.textContent = T.meter(step.size, step.capacity, step.copiedTotal);
    },
    caption(i) {
      if (i === 0) return T.start;
      const step = run[i - 1];
      return T.step(step.value, step.size, step.capacity, step.copied) + (i === run.length ? T.done(run.length, step.copiedTotal) : '');
    }
  });
  return () => stepper.stop();
}
