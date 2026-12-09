import { h } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { createStepper } from '../stepper.js';
import { divisorsOf, doorPasses } from '../traces.js';

const T = PLAY.doors;
const DOORS = 100;
const COLUMNS = 10;

/** The hundred doors (lecture 16): pass after pass, every p-th door is flipped, and the doors left open are the squares. Point at a door to see which passes flipped it. */
export function mount(body) {
  body.replaceChildren(); // the sentence the frame was drawn with
  const run = doorPasses(DOORS);
  const info = h('p', { class: 'dr__info', 'aria-live': 'polite' }, T.hint);
  let doors = [];

  function show(door) {
    info.textContent = T.door(door, run.touched[door], divisorsOf(door));
  }

  function build(stage) {
    doors = Array.from({ length: DOORS }, (_, index) => {
      const door = index + 1;
      return h('button', {
        type: 'button', class: 'dr__door', tabindex: '-1', 'data-door': door,
        onPointerenter: () => show(door), onFocus: () => show(door), onClick: () => show(door)
      }, String(door));
    });
    stage.replaceChildren(h('div', { class: 'dr', style: `--dr-cols:${COLUMNS}`, role: 'group', 'aria-label': T.grid }, h('div', { class: 'dr__grid' }, ...doors), info));
  }

  const stepper = createStepper(body, {
    label: 'The hundred doors', unit: T.unit, count: DOORS + 1, autoPlayMs: 550, build,
    render(i) {
      const step = i === 0 ? null : run.passes[i - 1];
      const open = new Set(step ? step.open : []);
      const flipped = new Set(step ? step.flipped : []);
      doors.forEach((el, index) => {
        const door = index + 1;
        el.classList.toggle('is-open', open.has(door));
        el.classList.toggle('is-flipped', flipped.has(door));
        el.setAttribute('aria-label', `Door ${door}: ${open.has(door) ? 'open' : 'shut'}`);
      });
    },
    caption(i) {
      if (i === 0) return T.start;
      const step = run.passes[i - 1];
      return T.step(step.pass, step.flipped, step.open.length) + (i === DOORS ? ' ' + T.last(step.open) : '');
    }
  });
  return () => stepper.stop();
}
