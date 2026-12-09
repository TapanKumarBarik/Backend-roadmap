import { h, whole } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { createStepper } from '../stepper.js';
import { divisionSteps } from '../traces.js';

const T = PLAY.convert;

/** Converting a number to base 2, 8 or 16 by repeated division (lecture 5), one division at a time, then the remainders read backwards. */
export function mount(body) {
  let n = 90;
  let base = 2;
  let run = divisionSteps(n, base);
  let rows = [];
  let found = [];
  let backwards = [];
  let backRow = null;

  const number = h('input', { type: 'number', class: 'lec-input', min: '0', max: '9999', value: String(n), inputmode: 'numeric' });
  const baseButtons = Object.keys(T.bases).map((b) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(Number(b) === base), onClick: () => change(n, Number(b)) }, T.bases[b]));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('label', { class: 'lec-field' }, h('span', {}, T.number), number),
    h('div', { class: 'lec-field' }, h('span', {}, T.base), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.base }, ...baseButtons))));

  function build(stage) {
    stage.replaceChildren();
    rows = run.steps.map((step) => h('li', { class: 'bc__row' },
      h('span', { class: 'bc__sum' }, `${step.value} ÷ ${base} = ${step.quotient}`),
      h('span', { class: 'bc__rem' }, `${T.keep}: `, h('b', {}, String(step.remainder)), step.digit !== String(step.remainder) ? ` → ${step.digit}` : '')));
    found = run.steps.map((step) => h('span', { class: 'bc__digit' }, step.digit));
    backwards = [...run.steps].reverse().map((step) => h('span', { class: 'bc__digit bc__digit--out' }, step.digit));
    backRow = h('div', { class: 'bc__line bc__line--out' }, h('span', { class: 'bc__label' }, T.backwards), h('span', { class: 'bc__digits' }, ...backwards));
    stage.append(h('div', { class: 'bc' },
      h('ol', { class: 'bc__list' }, ...rows),
      h('div', { class: 'bc__line' }, h('span', { class: 'bc__label' }, T.inOrder), h('span', { class: 'bc__digits' }, ...found)),
      backRow));
  }

  const stepper = createStepper(body, {
    label: 'Converting a number by repeated division', unit: T.unit, count: run.steps.length + 2, autoPlayMs: 1500, build,
    render(i) {
      rows.forEach((row, j) => { row.classList.toggle('is-shown', j < i); row.classList.toggle('is-now', j === i - 1); });
      found.forEach((digit, j) => digit.classList.toggle('is-shown', j < i));
      backRow.classList.toggle('is-shown', i === run.steps.length + 1);
    },
    caption(i) {
      if (i === 0) return T.start(n, base);
      if (i <= run.steps.length) {
        const step = run.steps[i - 1];
        return T.division(step.value, base, step.quotient, step.remainder, step.digit) + (step.quotient === 0 ? ` ${T.stop}` : '');
      }
      return T.last(n, base, run.digits);
    }
  });

  function change(nextN, nextBase) {
    n = nextN;
    base = nextBase;
    run = divisionSteps(n, base);
    baseButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(Number(Object.keys(T.bases)[i]) === base)));
    build(stepper.stage);
    stepper.setCount(run.steps.length + 2, 0);
  }
  number.addEventListener('input', () => {
    const next = whole(number.value, 0, 9999, n);
    if (number.value !== '' && next !== n) change(next, base);
  });
  return () => stepper.stop();
}
