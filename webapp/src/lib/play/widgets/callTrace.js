import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { callTrace } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.trace;

/** The calls and returns of factorial, the digit sum and Fibonacci, with the stack of waiting calls drawn as it grows and shrinks (lecture 22). */
export function mount(body) {
  let fn = T.functions[0];
  const inputs = Object.fromEntries(T.functions.map((f) => [f.id, f.n]));
  let run = callTrace(fn.id, inputs[fn.id]);
  let stackEl = null;
  let depthEl = null;
  let deepestEl = null;
  let callsEl = null;

  const fnButtons = T.functions.map((f) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { fn = f; change(); } }, f.label));
  // one number control for each function, so each keeps its own range and presets; only the chosen function's is shown
  const controls = Object.fromEntries(T.functions.map((f) => [f.id, numberControls(T.n, f.max, f.min, f.n, f.presets, T.tryN, (next) => { inputs[f.id] = next; change(); })]));
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...fnButtons))),
    ...Object.values(controls).map((c) => c.el));

  function build(stage) {
    stackEl = h('ul', { class: 'rs__stack', 'aria-label': T.stackLabel, style: `--rows:${Math.max(1, run.deepest)}` });
    depthEl = h('b', { class: 'ar__n' });
    deepestEl = h('b', { class: 'ar__n' });
    callsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'rs' },
      h('p', { class: 'rs__label' }, T.stackLabel), stackEl,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.depth), depthEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.deepest), deepestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.calls), callsEl))));
  }

  const stepper = createStepper(body, {
    label: 'The call stack of a recursive function', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      const frames = step.stack.map((label, i) => {
        const top = i === step.stack.length - 1;
        let note = T.frame.waits(step.stack[i + 1]);
        let cls = 'rs__frame';
        if (top) {
          cls += ' is-top';
          if (step.kind === 'call') note = T.frame.called;
          else if (step.kind === 'base') note = T.frame.base(step.value);
          else { note = T.frame.returns(step.value, /^(the base case|one digit|a base case)$/.test(step.expr) ? '' : step.expr); cls += ' is-answer'; }
        }
        return h('li', { class: cls }, label, h('small', {}, note));
      });
      stackEl.replaceChildren(...(frames.length ? frames : [h('li', { class: 'rs__empty' }, T.emptyStack)]));
      depthEl.textContent = String(step.stack.length);
      deepestEl.textContent = String(step.deepest);
      callsEl.textContent = String(step.calls);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(`${fn.id === 'digits' ? 'digit_sum' : fn.id === 'fibonacci' ? 'fib' : 'factorial'}(${inputs[fn.id]})`);
      if (step.kind === 'done') return T.done(step);
      if (step.kind === 'call') return T.call(step);
      return step.kind === 'base' ? T.base(step) : T.ret(step);
    }
  });

  function change() {
    run = callTrace(fn.id, inputs[fn.id]);
    fnButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.functions[i] === fn)));
    for (const f of T.functions) {
      controls[f.id].el.hidden = f !== fn;
      controls[f.id].input.value = String(inputs[f.id]);
      markPresets(controls[f.id], f.presets, inputs[f.id]);
    }
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  fnButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.functions[i] === fn)));
  for (const f of T.functions) {
    controls[f.id].el.hidden = f !== fn;
    markPresets(controls[f.id], f.presets, inputs[f.id]);
  }
  return () => stepper.stop();
}
