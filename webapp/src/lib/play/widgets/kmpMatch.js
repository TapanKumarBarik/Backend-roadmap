import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { kmpRun } from '../traces/kmp.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.kmpMatch;

/** KMP (lecture 51): the text and the pattern in two rows, the matched part marked, and what the lps array does when a letter does not match: the pattern slides, the text place stays. */
export function mount(body) {
  let preset = T.presets[0];
  let run = kmpRun(preset.text, preset.pattern);
  let textRow = null;
  let patRow = null;
  let lpsRow = null;
  let foundEl = null;
  let looksEl = null;
  let slowEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    textRow = cellRow([...preset.text], { label: T.text });
    patRow = cellRow([...preset.pattern], { label: T.pattern });
    lpsRow = cellRow(run.lps, { label: T.lps });
    foundEl = h('b', { class: 'ar__n' });
    looksEl = h('b', { class: 'ar__n' });
    slowEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.text), textRow.el,
      h('p', { class: 'fl__legend' }, T.pattern), patRow.el,
      h('p', { class: 'fl__legend' }, T.lps), lpsRow.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), key('range', T.zones.matched), key('hit', T.zones.found), key('dim', T.zones.rest)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.found), foundEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), looksEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.slow), slowEl))));
  }

  const stepper = createStepper(body, {
    label: 'Searching for a pattern with the lps array', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      const m = preset.pattern.length;
      const look = step.kind === 'look' ? step : null;
      const all = look ? look.all : step.found || [];
      const inFound = (i) => all.some((start) => i >= start && i < start + m);
      textRow.mark((i) => {
        if (look && i === look.i) return look.same ? 'now' : 'dim';
        if (look && i >= look.i - look.j && i < look.i) return 'range';
        return inFound(i) ? 'hit' : '';
      });
      patRow.mark((k) => {
        if (look && k === look.j) return look.same ? 'now' : 'dim';
        if (look && k < look.j) return 'range';
        return '';
      });
      lpsRow.mark((k) => (look && look.how === 'fall' && k === look.j - 1 ? 'now' : ''));
      textRow.pointers(look ? { i: look.i } : {});
      patRow.pointers(look ? { j: look.j } : {});
      foundEl.textContent = String(all.length);
      looksEl.textContent = String(step.looks);
      slowEl.textContent = String(run.slow);
    },
    caption(s) {
      const step = run.steps[s];
      const base = { n: preset.text.length, m: preset.pattern.length };
      if (step.kind === 'start') return T.start({ ...base, lps: run.lps });
      if (step.kind === 'done') return T.done({ ...base, ...step });
      return T[step.how]({ ...base, ...step, a: preset.text[step.i], b: preset.pattern[step.j], lpsAt: run.lps[Math.max(0, step.j - 1)] });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = kmpRun(preset.text, preset.pattern);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
