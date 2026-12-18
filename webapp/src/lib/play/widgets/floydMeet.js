import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { floydRun } from '../traces/floyd.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.floydMeet;

/** Finding where a cycle begins in a linked list (lecture 54): a slow and a fast pointer meet, then one pointer starts again at the head and both walk to the start of the cycle. */
export function mount(body) {
  let preset = T.presets[0];
  let run = floydRun(preset.n, preset.pos);
  let nodes = null;
  let shapeEl = null;
  let roundsEl = null;
  let walksEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    nodes = cellRow(Array.from({ length: preset.n }, (_, i) => i), { label: T.nodes });
    shapeEl = h('p', { class: 'fl__legend' }, T.shape(preset.n, preset.pos));
    roundsEl = h('b', { class: 'ar__n' });
    walksEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.nodes), nodes.el, shapeEl,
      h('p', { class: 'fl__legend' }, key('now', T.zones.slow), key('hit', T.zones.fast), key('range', T.zones.start)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.rounds), roundsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.walks), walksEl))));
  }

  const stepper = createStepper(body, {
    label: 'Finding the start of a cycle in a linked list', unit: T.unit, count: run.steps.length, autoPlayMs: 1200, build,
    render(s) {
      const step = run.steps[s];
      const phase2 = step.walker !== -1;
      nodes.mark((i) => {
        if (step.kind === 'found' && i === step.start) return 'range';
        if (i === step.slow) return 'now';
        if (phase2 ? i === step.walker : i === step.fast) return 'hit';
        return '';
      });
      const ptr = { slow: step.slow };
      if (phase2) ptr.walker = step.walker;
      else if (step.fast !== -1) ptr.fast = step.fast;
      nodes.pointers(ptr);
      roundsEl.textContent = String(step.rounds);
      walksEl.textContent = String(step.walks);
    },
    caption(s) {
      const step = run.steps[s];
      return T[step.kind]({ n: preset.n, pos: preset.pos, slow: step.slow, fast: step.fast, walker: step.walker, rounds: step.rounds, walks: step.walks, start: run.start });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = floydRun(preset.n, preset.pos);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
