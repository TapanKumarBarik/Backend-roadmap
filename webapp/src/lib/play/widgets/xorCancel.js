import { h } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { createStepper } from '../stepper.js';
import { bitsOf as bitsAt, xorSteps } from '../traces.js';

const T = PLAY.xor;
const WIDTH = 5; // every number is below 32, so five bits show it
const START = [4, 9, 4, 7, 9];

/** A list in which every number appears twice except one, in a random order. The numbers are 1 to 31 and all different. */
function randomList() {
  const pool = Array.from({ length: 31 }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  const [single, ...pairs] = pool.slice(0, 1 + (Math.random() < 0.5 ? 2 : 3));
  return [...pairs, ...pairs, single].sort(() => Math.random() - 0.5);
}

const bitsOf = (value) => bitsAt(value, WIDTH);

/** XOR a list from the left, one number at a time (lecture 5): the running value, the next number, and the bits that were on in both and cancel. */
export function mount(body) {
  let list = [...START];
  let steps = xorSteps(list);
  let chips = [];
  const lines = {};

  const shuffle = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { list = randomList(); steps = xorSteps(list); build(stepper.stage); stepper.setCount(list.length + 1, 0); } }, T.shuffle);
  body.replaceChildren(h('div', { class: 'lec-controls' }, shuffle));

  function line(name, label) {
    const cells = Array.from({ length: WIDTH }, () => h('span', { class: 'xc__bit' }, '0'));
    const dec = h('span', { class: 'xc__dec' });
    lines[name] = { cells, dec, el: h('div', { class: 'xc__line', 'data-line': name }, h('span', { class: 'xc__label' }, label), h('span', { class: 'xc__bits' }, ...cells), dec) };
    return lines[name].el;
  }

  function build(stage) {
    chips = list.map((value) => h('span', { class: 'xc__chip' }, String(value)));
    stage.replaceChildren(h('div', { class: 'xc' },
      h('div', { class: 'xc__list', 'aria-label': T.list }, ...chips),
      line('before', T.before),
      line('value', T.value),
      h('div', { class: 'xc__rule', 'aria-hidden': 'true' }, '^'),
      line('after', T.after)));
  }

  function draw(name, value, cancelled = 0) {
    const bits = bitsOf(value);
    lines[name].cells.forEach((cell, i) => {
      cell.textContent = String(bits[i]);
      cell.classList.toggle('is-on', bits[i] === 1);
      cell.classList.toggle('is-cancel', ((cancelled >> (WIDTH - 1 - i)) & 1) === 1);
    });
    lines[name].dec.textContent = String(value);
  }

  const stepper = createStepper(body, {
    label: 'XOR a list from the left', unit: T.unit, count: list.length + 1, autoPlayMs: 1800, build,
    render(i, stage) {
      const step = i === 0 ? null : steps[i - 1];
      draw('before', step ? step.before : 0, step ? step.cancelled : 0);
      draw('value', step ? step.value : 0, step ? step.cancelled : 0);
      draw('after', step ? step.after : 0);
      lines.value.el.classList.toggle('is-idle', !step);
      chips.forEach((chip, j) => { chip.classList.toggle('is-done', j < i - 1); chip.classList.toggle('is-now', j === i - 1); });
      stage.classList.toggle('is-last', i === list.length);
    },
    caption(i) {
      if (i === 0) return T.start;
      const step = steps[i - 1];
      return T.step(step.value, step.before, step.after, step.cancelled !== 0) + (i === list.length ? ' ' + T.last(step.after) : '');
    }
  });
  return () => stepper.stop();
}
