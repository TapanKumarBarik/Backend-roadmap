import { h, whole } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { num } from '../format.js';
import { createStepper } from '../stepper.js';
import { euclidRun } from '../traces/problems.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.euclid;

/** Euclid's algorithm one division at a time, each shown as a = q × b + r on a bar, with the least common multiple at the end (lecture 15). */
export function mount(body) {
  let [a, b] = T.presets[0];
  let run = euclidRun(a, b);
  let rows = [];

  const inputA = h('input', { type: 'number', class: 'lec-input', min: '1', max: String(T.max), value: String(a), inputmode: 'numeric' });
  const inputB = h('input', { type: 'number', class: 'lec-input', min: '1', max: String(T.max), value: String(b), inputmode: 'numeric' });
  const buttons = T.presets.map(([x, y]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(x, y) }, `${x}, ${y}`));
  const typed = () => {
    const x = whole(inputA.value, 1, T.max, null);
    const y = whole(inputB.value, 1, T.max, null);
    if (inputA.value !== '' && inputB.value !== '' && x != null && y != null) change(x, y, true);
  };
  inputA.addEventListener('input', typed);
  inputB.addEventListener('input', typed);
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('label', { class: 'lec-field' }, h('span', {}, T.a), inputA),
    h('label', { class: 'lec-field' }, h('span', {}, T.b), inputB),
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    rows = run.steps.map((step) => {
      const parts = T.parts(step);
      const share = (step.q * step.b) / step.a;
      const times = h('span', { class: 'eu__part eu__part--times', style: `flex-basis:${Math.max(share * 100, 4)}%` }, parts.times);
      const rest = step.r ? h('span', { class: 'eu__part eu__part--rest', style: `flex-basis:${Math.max((step.r / step.a) * 100, 4)}%` }, parts.rest) : null;
      const bar = h('div', { class: 'eu__bar', 'aria-hidden': 'true' }, times, rest);
      const line = h('p', { class: 'eu__eq' }, `${num(step.a)} = ${step.q} × ${num(step.b)} + ${num(step.r)}`);
      return h('div', { class: 'eu__row' }, line, bar);
    });
    stage.replaceChildren(h('div', { class: 'eu' }, ...rows));
  }

  const stepper = createStepper(body, {
    label: "Euclid's algorithm", unit: T.unit, count: run.steps.length + 1, autoPlayMs: 1800, build,
    render(s) {
      rows.forEach((row, i) => {
        row.hidden = i >= s;
        row.classList.toggle('is-now', i === s - 1);
      });
    },
    caption(s) {
      if (s === 0) return T.start(a, b);
      return T.step(run.steps[s - 1]) + (s === run.steps.length ? T.done(a, b, run) : '');
    }
  });

  function change(x, y, fromInput) {
    a = x;
    b = y;
    run = euclidRun(a, b);
    if (!fromInput) { inputA.value = String(a); inputB.value = String(b); }
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i][0] === a && T.presets[i][1] === b)));
    build(stepper.stage);
    stepper.setCount(run.steps.length + 1, 0);
  }
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === 0)));
  return () => stepper.stop();
}
