import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { permRankSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.permRank;

/** The rank of a word among its permutations in dictionary order, one position at a time (lecture 37). */
export function mount(body) {
  let choice = 0;
  let word = T.presets[choice];
  let run = permRankSteps(word);
  let letters = cellRow([...word], { label: T.word });
  const rankEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    letters = cellRow([...word], { label: T.word });
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.word), letters.el,
      h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.rank), rankEl))));
  }

  const stepper = createStepper(body, {
    label: 'The rank of a word among its permutations', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      // the position being worked on is lit, the smaller letters after it are solid, the positions before it are faded
      letters.mark((k) => (step.i === null ? '' : k === step.i ? 'now' : step.smallerAt.includes(k) ? 'hit' : k < step.i ? 'dim' : ''));
      letters.pointers(step.i === null ? {} : { i: step.i });
      rankEl.textContent = String(step.rank);
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(word);
      return T.step(step, word) + (i === run.steps.length - 1 ? T.done(word, run.rank) : '');
    }
  });

  function change(next) {
    choice = next;
    word = T.presets[choice];
    run = permRankSteps(word);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
