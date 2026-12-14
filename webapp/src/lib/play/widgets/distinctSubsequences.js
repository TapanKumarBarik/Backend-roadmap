import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { createStepper } from '../stepper.js';
import { distinctSubsequences } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.distinct;
const WORDS = ['abc', 'aab', 'abcab', 'aaaaa'];

/** Counting the different subsequences of a word a letter at a time: the new letter goes after every subsequence so far, and the results made at its last visit are not new (lecture 26). */
export function mount(body) {
  let word = 'abcab';
  let run = distinctSubsequences(word);
  /** @type {HTMLElement[]} */
  let letters = [];
  let listEl = h('ul', { class: 'rs__chips' });
  let readEl = h('b');
  let totalEl = h('b');
  let againEl = h('b');
  const meter = (label, value) => h('p', { class: 'ar__meter' }, h('span', {}, label), value);

  const wordButtons = WORDS.map((w) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { word = w; change(); } }, w));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.words), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.words }, ...wordButtons))));
  const mark = () => wordButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(WORDS[k] === word)));

  function build(stage) {
    letters = [...word].map((c) => h('span', { class: 'sc__item' }, h('b', {}, c), h('small', {})));
    listEl = h('ul', { class: 'rs__chips', 'aria-label': T.listLabel });
    readEl = h('b', { class: 'ar__n' });
    totalEl = h('b', { class: 'ar__n' });
    againEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'rs' },
      h('div', { class: 'sc__items' }, ...letters),
      h('p', { class: 'rs__label' }, T.listLabel), listEl,
      h('div', { class: 'ar__meters' }, meter(T.meters.read, readEl), meter(T.meters.total, totalEl), meter(T.meters.again, againEl))));
  }

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length, autoPlayMs: 1000, build,
    render(i) {
      const step = run.steps[i];
      letters.forEach((el, j) => {
        const state = j < step.index - 1 ? 'read' : (j === step.index - 1 ? 'now' : 'later');
        el.className = `sc__item is-${state === 'read' ? 'take' : state}`;
        el.querySelector('small').textContent = T.state[state];
      });
      const fresh = new Set(step.added);
      listEl.replaceChildren(...step.list.map((s) => h('li', { class: `rs__chip${fresh.has(s) ? ' is-hit' : ''}` }, s || T.dash)));
      readEl.textContent = String(step.index);
      totalEl.textContent = String(step.total);
      againEl.textContent = String(step.again);
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(word);
      return (step.last === 0 ? T.first(step) : T.again(step)) + (i === run.steps.length - 1 ? T.done(run) : '');
    }
  });

  function change() {
    run = distinctSubsequences(word);
    mark();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  mark();
  return () => stepper.stop();
}
