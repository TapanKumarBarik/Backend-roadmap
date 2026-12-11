import { h } from '../dom.js';
import { PLAY_HASHING } from '../../../config/play-hashing.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { runStarts } from '../traces/keys.js';

export const SHEET = 'hashing';
const T = PLAY_HASHING.starts;

/** The longest run of consecutive numbers: counting upward only from the numbers whose predecessor is missing, against counting from every number (lecture 20). */
export function mount(body) {
  let preset = T.presets[0];
  let values = preset.values;
  let onlyStarts = true;
  let run = runStarts(values, onlyStarts);
  let other = runStarts(values, !onlyStarts);
  let row = null;
  let looksEl = null;
  let bestEl = null;
  let otherEl = null;

  const listButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  const modeButtons = [true, false].map((only) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => setMode(only) }, only ? T.modes.starts : T.modes.every));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...listButtons)),
    h('div', { class: 'lec-field' }, h('span', {}, T.mode), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.mode }, ...modeButtons))));

  const key = (state, words) => h('span', { class: 'tt__key' }, h('i', { class: `tt__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(run.distinct, { label: T.row });
    looksEl = h('b', { class: 'ar__n' });
    bestEl = h('b', { class: 'ar__n' });
    otherEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'tt' },
      h('p', { class: 'tt__label' }, T.row), row.el,
      h('p', { class: 'tt__legend' }, key('now', T.keys.now), key('range', T.keys.range), key('hit', T.keys.hit)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), looksEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.best), bestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.other), otherEl))));
  }

  const stepper = createStepper(body, {
    label: 'The longest run of consecutive numbers', unit: T.unit, count: run.steps.length, autoPlayMs: 1700, build,
    render(s) {
      const step = run.steps[s];
      const finished = step.kind === 'done';
      const at = (x) => run.distinct.indexOf(x);
      const visited = new Set(run.steps.slice(1, s + 1).map((x) => x.x));
      const walking = new Set(step.kind === 'walk' ? step.run : []);
      const best = new Set(finished ? step.bestRun : []);
      row.mark((i) => {
        const x = run.distinct[i];
        if (best.has(x)) return 'hit';
        if (walking.has(x)) return 'range';
        if (step.x === x) return 'now';
        return visited.has(x) ? 'done' : '';
      });
      row.pointers(step.x === undefined ? {} : { x: at(step.x) });
      looksEl.textContent = String(step.looks);
      bestEl.textContent = String(step.best);
      otherEl.textContent = String(other.looks);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(run.order.length, onlyStarts);
      if (step.kind === 'done') return T.done(step, other.looks).trim();
      return step.kind === 'skip' ? T.skip(step) : T.walk(step, onlyStarts);
    }
  });

  function pick(next) {
    preset = next;
    values = next.values;
    change();
  }

  function setMode(only) {
    onlyStarts = only;
    change();
  }

  function change() {
    run = runStarts(values, onlyStarts);
    other = runStarts(values, !onlyStarts);
    listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    modeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String((i === 0) === onlyStarts)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  modeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String((i === 0) === onlyStarts)));
  return () => stepper.stop();
}
