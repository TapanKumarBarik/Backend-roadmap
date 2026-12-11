import { h } from '../dom.js';
import { PLAY_STRINGS } from '../../../config/play-strings.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { expandCentres } from '../traces/strings.js';

export const SHEET = 'strings';
const T = PLAY_STRINGS.centres;
const clean = (value) => value.replace(/[^A-Za-z0-9]/g, '').slice(0, 9);

/** The longest palindromic substring: grow outward from each of the 2n - 1 centres, a character or a gap, and keep the first longest (lecture 21). */
export function mount(body) {
  let text = T.presets[0].text;
  let run = expandCentres(text);
  let row = null;
  let checksEl = null;
  let bestEl = null;
  let allEl = null;

  const input = h('input', { type: 'text', class: 'lec-input sg__text', value: text, maxlength: '9', autocomplete: 'off', spellcheck: 'false', 'aria-label': T.text });
  const buttons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { text = p.text; input.value = text; change(); } }, p.label));
  input.addEventListener('input', () => { text = clean(input.value); change(); });
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('label', { class: 'lec-field' }, h('span', {}, T.text), input),
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'sg__key' }, h('i', { class: `sg__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(run.chars.length ? run.chars : ['·'], { label: T.row });
    checksEl = h('b', { class: 'ar__n' });
    bestEl = h('b', { class: 'ar__n' });
    allEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'sg' },
      h('p', { class: 'sg__label' }, T.row), row.el,
      h('p', { class: 'sg__legend' }, key('now', T.keys.now), key('range', T.keys.range), key('hit', T.keys.hit)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.checks), checksEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.best), bestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.all), allEl))));
  }

  const stepper = createStepper(body, {
    label: 'The longest palindromic substring', unit: T.unit, count: run.steps.length, autoPlayMs: 1700, build,
    render(s) {
      const step = run.steps[s];
      const [bestStart, bestLength] = step.best;
      const inBest = (i) => i >= bestStart && i < bestStart + bestLength;
      const grown = step.kind === 'centre' && step.length > 0 ? [step.left, step.right] : null;
      row.mark((i) => {
        if (step.kind === 'centre' && step.stop && (i === step.stop[0] || i === step.stop[1])) return 'now';
        if (inBest(i)) return 'hit';
        if (grown && i >= grown[0] && i <= grown[1]) return 'range';
        return '';
      });
      if (step.kind === 'centre') {
        const [a, b] = step.from;
        row.pointers(a === b ? { centre: a } : { 'gap →': a });
      } else row.pointers({});
      checksEl.textContent = String(step.kind === 'start' ? 0 : step.kind === 'done' ? step.total : step.total);
      bestEl.textContent = String(bestLength);
      allEl.textContent = String((run.chars.length * (run.chars.length + 1)) / 2);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(run.chars.length);
      if (step.kind === 'done') return T.done(run).trim() || T.start(0);
      return T.centre(step, run.chars);
    }
  });

  function change() {
    run = expandCentres(text);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].text === text)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].text === text)));
  return () => stepper.stop();
}
