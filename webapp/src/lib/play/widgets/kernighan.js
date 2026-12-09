import { h, whole } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { bitRow } from '../bitRow.js';
import { createStepper } from '../stepper.js';
import { kernighanSteps } from '../traces.js';

const T = PLAY.kernighan;

/** Kernighan's bit count (lecture 6): n = n & (n − 1) until n is 0, one step for every 1 bit. */
export function mount(body) {
  let n = 180; // the number of the lecture's example for the two tricks
  let run = kernighanSteps(n);
  const rows = { before: bitRow(T.rows.before, null), minusOne: bitRow(T.rows.minusOne, null), after: bitRow(T.rows.after, null) };
  let tally = null;

  const number = h('input', { type: 'number', class: 'lec-input', min: '0', max: '255', value: String(n), inputmode: 'numeric' });
  number.addEventListener('input', () => {
    const next = whole(number.value, 0, 255, n);
    if (number.value !== '' && next !== n) change(next);
  });
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field' }, h('span', {}, T.number), number)));

  function build(stage) {
    tally = h('p', { class: 'kn__tally' });
    stage.replaceChildren(h('div', { class: 'bt kn' }, rows.before.el, rows.minusOne.el, h('div', { class: 'bt__rule', 'aria-hidden': 'true' }), rows.after.el, tally));
  }

  const stepper = createStepper(body, {
    label: "Kernighan's bit count", unit: T.unit, count: run.steps.length + 1, autoPlayMs: 1500, build,
    render(i) {
      const step = i === 0 ? null : run.steps[i - 1];
      const value = step ? step.before : n;
      rows.before.update(value, null, value & -value);
      rows.minusOne.el.hidden = !step;
      rows.after.el.hidden = !step;
      if (step) {
        rows.minusOne.update(step.minusOne, step.before);
        rows.after.update(step.after, step.before);
      }
      tally.textContent = `${T.ones}: ${i} · ${T.shifting} 8 steps`;
    },
    caption(i) {
      if (run.ones === 0) return T.zero(n);
      if (i === 0) return T.start(n);
      return T.step(run.steps[i - 1]) + (i === run.ones ? T.done(run.ones, 8) : '');
    }
  });

  function change(next) {
    n = next;
    run = kernighanSteps(n);
    stepper.setCount(run.steps.length + 1, 0);
  }
  return () => stepper.stop();
}
