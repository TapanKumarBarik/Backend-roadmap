import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { numberControls, markPresets } from '../controls.js';
import { treeLevels, treeMax } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.tree;
const fmt = (n) => n.toLocaleString('en-US');
const presetsFor = (shape) => (shape === 'hanoi' || shape === 'slices' ? T.presets.step : T.presets.halve);

/** The tree of calls of a recurrence, one level at a time: calls, size, work, the cost of each level, the total and who pays (lecture 24). */
export function mount(body) {
  /** @type {import('../traces/recursion.js').TreeShape} */
  let shape = 'split-n';
  let n = 16;
  let controls = null;
  const holder = h('div', { class: 'rs__k' });
  const likeEl = h('p', { class: 'rs__note' });
  const levelsEl = h('ol', { class: 'rs__levels' });
  const verdictEl = h('p', { class: 'rs__note', 'aria-live': 'polite' });
  const meters = {};
  const meter = (key) => { meters[key] = h('b', { class: 'ar__n' }); return h('p', { class: 'ar__meter' }, h('span', {}, T.meters[key]), meters[key]); };

  const shapeButtons = T.shapes.map((s) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { shape = /** @type {import('../traces/recursion.js').TreeShape} */ (s.id); n = Math.min(n, treeMax(shape)); drawControls(); draw(); } }, s.label));
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.rule), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.rule }, ...shapeButtons))),
    holder,
    h('div', { class: 'rs' }, likeEl, h('div', { class: 'ar__meters' }, meter('levels'), meter('total'), meter('ratio')),
      h('p', { class: 'rs__label' }, T.levelsLabel), levelsEl, verdictEl));

  // the number box is made again when the rule changes (the biggest size differs); typing in it only redraws the tree, so the cursor stays
  function drawControls() {
    controls = numberControls(T.n, treeMax(shape), 1, n, presetsFor(shape), T.tryN, (next) => { n = next; draw(); }, fmt);
    holder.replaceChildren(controls.el);
  }

  function draw() {
    const run = treeLevels(shape, n);
    const biggest = Math.max(...run.levels.map((level) => level.cost));
    levelsEl.replaceChildren(...run.levels.map((level, i) => {
      const bar = h('i', {});
      bar.style.setProperty('--w', `${Math.max(1, Math.round((level.cost / biggest) * 100))}%`);
      return h('li', { class: 'rs__lvl' },
        h('span', { class: 'rs__lvlname' }, T.level(i)),
        h('span', { class: 'rs__bar' }, bar),
        h('b', { class: 'rs__lvlcost' }, fmt(level.cost)),
        h('small', { class: 'rs__lvlnote' }, T.note(level)));
    }));
    meters.levels.textContent = String(run.levels.length);
    meters.total.textContent = fmt(run.total);
    meters.ratio.textContent = T.ratio(run);
    likeEl.textContent = T.like(T.shapes.find((s) => s.id === shape));
    verdictEl.textContent = T.verdict(run);
    shapeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.shapes[i].id === shape)));
    markPresets(controls, presetsFor(shape), n);
  }

  drawControls();
  draw();
  return () => {};
}
