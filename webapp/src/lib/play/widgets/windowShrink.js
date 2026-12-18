import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { windowRun } from '../traces/window.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.windowShrink;

/** The shortest window that holds every needed letter (lecture 52): a letter comes in on the right, and once nothing is missing, letters go on the left while the window still holds everything. */
export function mount(body) {
  let preset = T.presets[0];
  let run = windowRun(preset.text, preset.needed);
  let textRow = null;
  let needEl = null;
  let missingEl = null;
  let bestEl = null;
  let movesEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    textRow = cellRow([...preset.text], { label: T.text });
    needEl = h('p', { class: 'fl__legend' });
    missingEl = h('b', { class: 'ar__n' });
    bestEl = h('b', { class: 'ar__n' });
    movesEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.text), textRow.el, needEl,
      h('p', { class: 'fl__legend' }, key('range', T.zones.window), key('now', T.zones.taken), key('hit', T.zones.best), key('dim', T.zones.given)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.missing), missingEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.best), bestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.moves), movesEl))));
  }

  const stepper = createStepper(body, {
    label: 'The shortest window that holds the needed letters', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      const best = step.best;
      textRow.mark((i) => {
        if (step.kind === 'take' && i === step.r) return 'now';
        if (step.kind === 'give' && i === step.l - 1) return 'dim';
        if (i >= step.l && i <= step.r) return 'range';
        return best && i >= best.start && i < best.start + best.size ? 'hit' : '';
      });
      textRow.pointers(step.kind === 'start' || step.kind === 'done' ? {} : { left: step.l, right: step.r });
      needEl.textContent = T.table(step.need);
      missingEl.textContent = String(step.missing);
      bestEl.textContent = best ? String(best.size) : '-';
      movesEl.textContent = String(step.moves);
    },
    caption(s) {
      const step = run.steps[s];
      const base = { n: preset.text.length, needed: preset.needed, answer: run.answer };
      return T[step.kind]({ ...base, ...step, size: step.r - step.l + 1, word: preset.text.slice(step.l, step.r + 1) });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = windowRun(preset.text, preset.needed);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
