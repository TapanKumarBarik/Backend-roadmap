import { h } from '../dom.js';
import { PLAY_COMPLEXITY } from '../../../config/play-complexity.js';
import { createStepper } from '../stepper.js';
import { callTrace } from '../traces/complexity.js';

export const SHEET = 'complexity';
const T = PLAY_COMPLEXITY.stack;

/** A recursion on the call stack, one call and one return at a time (lecture 8): the deepest the stack gets is the memory the recursion uses. */
export function mount(body) {
  let choice = 1; // sum_to(10), the lecture's own example: eleven frames deep
  let run = trace();
  let deepestAt = deepestSoFar();
  let frames = [];
  let more = null;
  let meter = null;

  function trace() { return callTrace(T.presets[choice].kind, T.presets[choice].n); }
  function deepestSoFar() {
    let top = 0;
    return run.states.map((state) => (top = Math.max(top, state.stack.length)));
  }

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    frames = Array.from({ length: T.visible }, () => h('div', { class: 'cs__frame' }));
    more = h('p', { class: 'cs__more' });
    meter = h('p', { class: 'cs__meter' });
    stage.replaceChildren(h('div', { class: 'cs' }, h('p', { class: 'ds__label' }, T.heading), h('div', { class: 'cs__stack' }, ...frames), more, meter));
  }

  const stepper = createStepper(body, {
    label: 'The call stack', unit: T.unit, count: run.states.length, autoPlayMs: 700, build,
    render(i) {
      const { stack } = run.states[i];
      const top = [...stack].reverse(); // the newest frame is drawn first
      frames.forEach((frame, k) => {
        frame.hidden = k >= top.length;
        frame.textContent = top[k] ?? '';
        frame.classList.toggle('is-top', k === 0);
      });
      const hidden = Math.max(0, stack.length - T.visible);
      more.textContent = hidden ? T.below(hidden) : '';
      meter.textContent = T.meter(stack.length, deepestAt[i]);
    },
    caption(i) {
      const { event, stack } = run.states[i];
      if (!event) return T.start(run.label);
      const text = event.type === 'call' ? T.call(event.label, stack.length) : T.ret(event.label, event.value, stack.length + 1);
      return text + (i === run.states.length - 1 ? T.done(run.label, run.result, run.deepest) : '');
    }
  });

  function change(next) {
    choice = next;
    run = trace();
    deepestAt = deepestSoFar();
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    stepper.setCount(run.states.length, 0);
  }
  return () => stepper.stop();
}
