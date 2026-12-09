import { h } from '../dom.js';
import { PLAY_PREFIX } from '../../../config/play-prefix.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { carryForwardPairs } from '../traces/prefix.js';

export const SHEET = 'prefix';
const T = PLAY_PREFIX.carry;
const MAX = 14;

/** Counting A-before-G pairs in one pass by carrying how many A's have been seen (lecture 11). */
export function mount(body) {
  let text = T.presets[0];
  let run = carryForwardPairs(text);
  let row = null;
  let seenEl = null;
  let pairsEl = null;

  const buttons = T.presets.map((preset) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(preset) }, preset));
  const input = h('input', { type: 'text', class: 'lec-input', maxlength: String(MAX), value: text, autocapitalize: 'characters', spellcheck: 'false', 'aria-label': T.own });
  input.addEventListener('input', () => {
    const next = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, MAX);
    if (next) change(next, true);
  });
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons)),
    h('label', { class: 'lec-field' }, h('span', {}, T.own), input)));

  function build(stage) {
    row = cellRow([...text], { label: T.row });
    seenEl = h('b', { class: 'ar__n' });
    pairsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'cf' }, row.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.seen), seenEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.pairs), pairsEl))));
  }

  const stepper = createStepper(body, {
    label: 'Carry forward', unit: T.unit, count: run.length + 1, autoPlayMs: 1300, build,
    render(i) {
      // step 0 is before the first character; step k has read characters 0 .. k - 1
      const read = i - 1;
      const step = read >= 0 ? run[read] : { seen: 0, pairs: 0 };
      row.mark((k) => (k === read ? 'hit' : k < read ? (text[k] === 'A' ? 'range' : 'done') : ''));
      row.pointers(read >= 0 ? { i: read } : {});
      seenEl.textContent = String(step.seen);
      pairsEl.textContent = String(step.pairs);
    },
    caption(i) {
      if (i === 0) return T.start(text);
      return T.step(run[i - 1]) + (i === run.length ? T.done(run.length, run[i - 1].pairs) : '');
    }
  });

  function change(next, typed) {
    text = next;
    run = carryForwardPairs(text);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === text)));
    if (!typed) input.value = text;
    build(stepper.stage);
    stepper.setCount(run.length + 1, 0);
  }
  buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === text)));
  return () => stepper.stop();
}
