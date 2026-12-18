import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { createStepper } from '../stepper.js';
import { answerRun } from '../traces/searching.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.answer;
/** @param {{ kind: string }} item */
const kindOf = (item) => /** @type {'sqrt' | 'magical'} */ (item.kind);

/** A binary search on the answer: a strip of candidates, each a no or a yes, and the halving that finds where the no turns into yes (lecture 46). */
export function mount(body) {
  let preset = T.presets[0];
  let run = answerRun(kindOf(preset), preset.params);
  let cells = [];
  let loopsEl = null;
  let leftEl = null;

  const listButtons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseProblem), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseProblem }, ...listButtons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `an__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    cells = [];
    for (let x = run.first; x <= run.bound; x++) cells.push(h('span', { class: 'an__cell', title: String(x) }));
    loopsEl = h('b', { class: 'ar__n' });
    leftEl = h('b', { class: 'ar__n' });
    const ends = h('p', { class: 'an__ends' }, h('span', {}, String(run.first)), h('span', {}, String(run.bound)));
    stage.replaceChildren(h('div', { class: 'fl' },
      h('div', { class: 'an__strip', role: 'img', 'aria-label': `${T.row}: ${run.first} to ${run.bound}` }, ...cells), ends,
      h('p', { class: 'fl__legend' }, key('no', T.zones.no), key('yes', T.zones.yes), key('unknown', T.zones.unknown), key('now', T.zones.now)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), loopsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.left), leftEl))));
  }

  const stepper = createStepper(body, {
    label: 'Binary search on the answer', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      // a candidate below lo is a known no, one from hi on is a known yes (the last candidate always is), the rest are not known yet
      cells.forEach((cell, k) => {
        const x = run.first + k;
        const state = step.kind === 'look' && x === step.mid ? 'now' : x < step.lo ? 'no' : x >= step.hi ? 'yes' : 'unknown';
        cell.className = `an__cell is-${state}`;
      });
      loopsEl.textContent = String(step.looks);
      leftEl.textContent = String(step.hi - step.lo);
    },
    caption(s) {
      const step = run.steps[s];
      const base = { problem: preset.kind, params: preset.params };
      if (step.kind === 'start') return T.start({ ...base, count: run.bound - run.first + 1, first: run.first, bound: run.bound, question: T.question(preset.kind, preset.params) });
      if (step.kind === 'look') return T.look({ ...base, ...step });
      return T.done({ ...base, ...step });
    }
  });

  function press() {
    listButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset)));
  }

  function change(next) {
    preset = next;
    run = answerRun(kindOf(preset), preset.params);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
