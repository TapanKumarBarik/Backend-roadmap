import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { ruleResult, parseNumbers } from '../traces/sorting.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.rules;
const RULE_KEYS = Object.keys(T.rules);

/** One list of numbers, six rules for ordering it, and the number you get by writing them one after another: only the comparator a + b against b + a gives the largest (lecture 17). */
export function mount(body) {
  let numbers = parseNumbers(T.presets[0].text);
  let rule = 'descending'; // the first answer the lecture tries, and the wrong one
  let text = T.presets[0].text;

  const presetButtons = T.presets.map((preset) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => setList(preset.text) }, preset.label));
  const input = h('input', { type: 'text', class: 'lec-input lec-input--plain', maxlength: '40', value: text, inputmode: 'numeric', spellcheck: 'false', 'aria-label': T.own });
  const hint = h('span', { class: 'cm__hint', 'aria-live': 'polite' });
  input.addEventListener('input', () => {
    const typed = parseNumbers(input.value);
    hint.textContent = typed ? '' : T.needTwo;
    if (typed) setList(input.value, true);
  });
  const ruleButtons = RULE_KEYS.map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { rule = key; show(); } }, T.rules[key]));

  const order = h('span', { class: 'ar__chips' });
  const joined = h('b', { class: 'cm__num' });
  const best = h('b', { class: 'cm__num' });
  const note = h('p', { class: 'cm__note', 'aria-live': 'polite' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...presetButtons)),
      h('label', { class: 'lec-field' }, h('span', {}, T.own), input, hint)),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.rule), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.rule }, ...ruleButtons))),
    h('div', { class: 'cm' },
      h('div', { class: 'cm__row' }, h('span', { class: 'cm__label' }, T.order), order),
      h('div', { class: 'cm__row' }, h('span', { class: 'cm__label' }, T.joined), joined),
      h('div', { class: 'cm__row' }, h('span', { class: 'cm__label' }, T.best), best),
      note));

  function setList(next, typed) {
    text = next;
    numbers = parseNumbers(next);
    if (!typed) { input.value = text; hint.textContent = ''; }
    show();
  }

  function show() {
    const result = ruleResult(rule, numbers);
    const top = ruleResult('largest', numbers);
    ruleButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(RULE_KEYS[i] === rule)));
    presetButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].text === text)));
    order.replaceChildren(...result.order.map((n) => h('span', { class: 'ar__chip' }, String(n))));
    joined.textContent = result.joined;
    best.textContent = top.joined;
    const same = result.joined === top.joined;
    joined.classList.toggle('is-best', same);
    note.textContent = `${T.explain[rule]} ${same ? T.isBest : T.notBest(top.joined)}`;
  }

  show();
}
