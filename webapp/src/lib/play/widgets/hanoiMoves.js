import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { createStepper } from '../stepper.js';
import { hanoiTrace } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.hanoi;
const SIZES = [2, 3, 4, 5];
const PEGS = /** @type {const} */ (['A', 'B', 'C']);

/** The Tower of Hanoi one move at a time: the disks on the three pegs after each move of the recursion, and why each move carries the disk it does (lecture 24). */
export function mount(body) {
  let n = 3;
  let run = hanoiTrace(n);
  /** @type {HTMLElement[]} */
  let disks = [];
  /** @type {Record<string, HTMLElement>} */
  let pegs = {};
  let movesEl = h('b');
  let totalEl = h('b');
  let diskEl = h('b');
  const meter = (label, value) => h('p', { class: 'ar__meter' }, h('span', {}, label), value);

  const sizeButtons = SIZES.map((size) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { n = size; change(); } }, String(size)));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.disks), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.disks }, ...sizeButtons))));
  const markSizes = () => sizeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(SIZES[i] === n)));

  function build(stage) {
    disks = [];
    for (let size = 1; size <= n; size += 1) {
      const disk = h('span', { class: 'hn__disk' }, String(size));
      disk.style.setProperty('--w', `${Math.round(34 + (size / n) * 62)}%`);
      disks[size] = disk;
    }
    pegs = {};
    movesEl = h('b', { class: 'ar__n' });
    totalEl = h('b', { class: 'ar__n' }, String(run.moves));
    diskEl = h('b', { class: 'ar__n' });
    const columns = PEGS.map((name) => {
      pegs[name] = h('div', { class: 'hn__peg' });
      return h('div', { class: 'hn__col' }, pegs[name], h('small', { class: 'hn__name' }, T.peg(name)));
    });
    const row = h('div', { class: 'hn' }, ...columns);
    row.style.setProperty('--disks', String(n));
    stage.replaceChildren(h('div', { class: 'rs' }, row, h('div', { class: 'ar__meters' }, meter(T.meters.moves, movesEl), meter(T.meters.total, totalEl), meter(T.meters.disk, diskEl))));
  }

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length, autoPlayMs: 900, build,
    render(i) {
      const step = run.steps[i];
      // the first child of a peg is its bottom disk: the pegs are drawn upside down in CSS, so a disk is moved, never made again
      for (const name of PEGS) pegs[name].replaceChildren(...step.pegs[name].map((size) => disks[size]));
      disks.forEach((disk, size) => disk && disk.classList.toggle('is-moved', step.kind === 'move' && step.disk === size));
      movesEl.textContent = String(step.k);
      diskEl.textContent = step.kind === 'move' ? String(step.disk) : T.none;
    },
    caption(i) {
      const step = run.steps[i];
      if (step.kind === 'start') return T.start(run.n, run.moves);
      return i === run.moves ? T.done(step, run) : T.move(step, run);
    }
  });

  function change() {
    run = hanoiTrace(n);
    markSizes();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  markSizes();
  return () => stepper.stop();
}
