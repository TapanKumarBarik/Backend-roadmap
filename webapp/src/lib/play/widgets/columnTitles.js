import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellRow } from '../cells.js';
import { num } from '../format.js';
import { createStepper } from '../stepper.js';
import { columnNumberRun, columnTitleRun } from '../traces/problems.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.columns;

/** Spreadsheet columns both ways, one letter at a time: base 26 where the digits run from 1 to 26 and there is no zero (lecture 15). */
export function mount(body) {
  let mode = 0;
  /** @type {string | number} */
  let value = T.presets.toNumber[2]; // a title in the first mode, a number in the second; AA, the first title with two letters
  /** @type {any} */
  let run = columnNumberRun(String(value));
  let row = null;
  let nEl = null;
  let foundEl = null;

  const modeButtons = T.modes.map((m, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === mode), onClick: () => setMode(i) }, m.label));
  const tryBox = h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.tryThese });
  const ownLabel = h('span', {});
  const input = h('input', { type: 'text', class: 'lec-input', maxlength: '6', spellcheck: 'false', autocapitalize: 'characters' });
  input.addEventListener('input', () => {
    if (mode === 0) {
      const next = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, T.maxTitle);
      if (next) change(next, true);
    } else {
      const next = Number(input.value.replace(/[^0-9]/g, ''));
      if (next >= 1 && next <= T.maxNumber) change(next, true);
    }
  });
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...modeButtons)),
    h('div', { class: 'lec-field' }, h('span', {}, T.tryThese), tryBox),
    h('label', { class: 'lec-field' }, ownLabel, input)));

  const toNumber = () => mode === 0;
  const presetsNow = () => (toNumber() ? T.presets.toNumber : T.presets.toTitle);

  function build(stage) {
    nEl = h('b', { class: 'ar__n' });
    if (toNumber()) {
      row = cellRow([...String(value)], { label: T.letters });
      stage.replaceChildren(h('div', { class: 'cl' }, h('p', { class: 'ds__label' }, T.letters), row.el,
        h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.n), nEl))));
    } else {
      foundEl = h('div', { class: 'ar__chips' });
      stage.replaceChildren(h('div', { class: 'cl' },
        h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.n), nEl)),
        h('p', { class: 'ds__label' }, T.found), foundEl));
    }
  }

  const stepper = createStepper(body, {
    label: 'Spreadsheet columns', unit: T.unit, count: run.steps.length + 1, autoPlayMs: 1500, build,
    render(s) {
      if (toNumber()) {
        const at = s - 1;
        row.mark((k) => (k === at ? 'hit' : k < at ? 'done' : ''));
        row.pointers(at >= 0 ? { read: at } : {});
        nEl.textContent = s === 0 ? '0' : num(run.steps[at].after);
      } else {
        nEl.textContent = num(s === 0 ? Number(value) : run.steps[s - 1].quotient);
        foundEl.replaceChildren(...run.steps.slice(0, s).map((step) => h('span', { class: 'ar__chip' }, step.letter)));
      }
    },
    caption(s) {
      if (toNumber()) {
        if (s === 0) return T.startNumber(String(value));
        return T.letter(run.steps[s - 1]) + (s === run.steps.length ? T.doneNumber(String(value), run.number) : '');
      }
      if (s === 0) return T.startTitle(Number(value));
      return T.peel(run.steps[s - 1]) + (s === run.steps.length ? T.doneTitle(Number(value), run.title) : '');
    }
  });

  function fillControls() {
    modeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === mode)));
    tryBox.replaceChildren(...presetsNow().map((preset) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(String(preset) === String(value)), onClick: () => change(preset) }, String(preset))));
    ownLabel.textContent = toNumber() ? T.own.toNumber : T.own.toTitle;
    input.value = String(value);
    input.inputMode = toNumber() ? 'text' : 'numeric';
  }

  function change(next, typed) {
    value = next;
    run = toNumber() ? columnNumberRun(String(value)) : columnTitleRun(Number(value));
    if (!typed) input.value = String(value);
    tryBox.querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(String(presetsNow()[i]) === String(value))));
    build(stepper.stage);
    stepper.setCount(run.steps.length + 1, 0);
  }

  function setMode(next) {
    mode = next;
    value = presetsNow()[2]; // AA, or 27: the first value where the missing zero matters
    run = toNumber() ? columnNumberRun(String(value)) : columnTitleRun(Number(value));
    fillControls();
    build(stepper.stage);
    stepper.setCount(run.steps.length + 1, 0);
  }
  fillControls();
  return () => stepper.stop();
}
