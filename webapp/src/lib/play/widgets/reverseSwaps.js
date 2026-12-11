import { h } from '../dom.js';
import { PLAY_STRINGS } from '../../../config/play-strings.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { reverseSwaps } from '../traces/strings.js';

export const SHEET = 'strings';
const T = PLAY_STRINGS.reverse;
const clean = (value) => value.replace(/[^A-Za-z0-9]/g, '').slice(0, 9);

/** Reversing a text with two pointers on a list of its characters: swap the ends, move inward, stop when they meet (lecture 21). */
export function mount(body) {
  let text = T.presets[0].text;
  let run = reverseSwaps(text);
  let row = null;
  let swapsEl = null;
  let totalEl = null;

  const input = h('input', { type: 'text', class: 'lec-input sg__text', value: text, maxlength: '9', autocomplete: 'off', spellcheck: 'false', 'aria-label': T.text });
  const buttons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { text = p.text; input.value = text; change(); } }, p.label));
  input.addEventListener('input', () => { text = clean(input.value); change(); });
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('label', { class: 'lec-field' }, h('span', {}, T.text), input),
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'sg__key' }, h('i', { class: `sg__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(run.steps[0].chars.length ? run.steps[0].chars : ['·'], { label: T.row });
    swapsEl = h('b', { class: 'ar__n' });
    totalEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'sg' },
      h('p', { class: 'sg__label' }, T.row), row.el,
      h('p', { class: 'sg__legend' }, key('now', T.keys.now), key('done', T.keys.done)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.swaps), swapsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.total), totalEl))));
  }

  const stepper = createStepper(body, {
    label: 'Reversing with two pointers', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(s) {
      const step = run.steps[s];
      const chars = step.chars.length ? step.chars : ['·'];
      chars.forEach((c, i) => row.value(i, c));
      const finished = step.kind === 'done';
      row.mark((i) => {
        if (step.kind === 'swap' && (i === step.left || i === step.right)) return 'now';
        // everything outside the pointers has been swapped already
        if (step.kind === 'swap') return i < step.left || i > step.right ? 'done' : '';
        if (finished) return i < step.left || i > step.right ? 'done' : '';
        return '';
      });
      row.pointers(step.kind === 'swap' ? { left: step.left, right: step.right } : {});
      swapsEl.textContent = String(step.swaps);
      totalEl.textContent = String(Math.floor(text.length / 2));
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(text.length);
      if (step.kind === 'done') return T.done(run, text).trim();
      return T.swap(step, text.length);
    }
  });

  function change() {
    run = reverseSwaps(text);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].text === text)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].text === text)));
  return () => stepper.stop();
}
