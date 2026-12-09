import { h } from '../dom.js';
import { PLAY_COMPLEXITY } from '../../../config/play-complexity.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { pairBrute, pairSet } from '../traces/complexity.js';

export const SHEET = 'complexity';
const T = PLAY_COMPLEXITY.pairs;

/** The pair-sum search with a set (lecture 8): one look per number, and the set is the memory that makes it fast. */
export function mount(body) {
  let choice = 0;
  let setup = T.presets[choice];
  let run = pairSet(setup.nums, setup.target);
  let brute = pairBrute(setup.nums, setup.target).steps;
  let row = null;
  let chips = null;

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    row = cellRow(setup.nums, { label: `${T.list}: ${setup.nums.join(', ')}` });
    chips = h('div', { class: 'ar__chips', 'aria-live': 'off' });
    stage.replaceChildren(h('div', { class: 'ps' },
      h('p', { class: 'ds__label' }, `${T.list} · target ${setup.target}`), row.el,
      h('p', { class: 'ds__label' }, T.seen), chips));
  }

  const stepper = createStepper(body, {
    label: 'A set trades memory for time', unit: T.unit, count: run.trace.length + 1, autoPlayMs: 1500, build,
    render(i) {
      const look = i === 0 ? null : run.trace[i - 1];
      row.mark((k) => (k === i - 1 ? (look.hit ? 'hit' : 'now') : k < i - 1 ? 'done' : ''));
      row.pointers(look ? { x: i - 1 } : {});
      const seen = !look ? [] : look.hit ? look.seen : [...look.seen, look.x];
      chips.replaceChildren(...(seen.length ? seen.map((v) => h('span', { class: 'ar__chip' }, String(v))) : [h('span', { class: 'ar__none' }, T.empty)]));
    },
    caption(i) {
      if (i === 0) return T.start(setup.target);
      const look = run.trace[i - 1];
      const text = look.hit ? T.hit(look.x, look.need, setup.target) : T.miss(look.x, look.need, setup.target);
      return text + (i === run.trace.length ? T.done(run.found, run.steps, run.kept, brute) : '');
    }
  });

  function change(next) {
    choice = next;
    setup = T.presets[choice];
    run = pairSet(setup.nums, setup.target);
    brute = pairBrute(setup.nums, setup.target).steps;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.trace.length + 1, 0);
  }
  return () => stepper.stop();
}
