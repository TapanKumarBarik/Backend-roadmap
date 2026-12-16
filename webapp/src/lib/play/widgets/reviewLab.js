import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { CUTS, N, SCORERS, hitsAt, isHigh, pairShare, ranking, rmse, scores } from '../ml/review.js';

export const SHEET = 'ml';
const T = PLAY_ML.review;

const COLS = 20;
const CELL = 24;
const W = COLS * CELL + 20;
const ROWS = Math.ceil(N / COLS);
const H = ROWS * CELL + 34;

/** Rank 111 real held-out diabetes patients with four scorers and follow up the first k: the error of the numbers and the order of the list are different things. */
export function mount(body) {
  const state = { scorer: 'ridge', cut: 1, k: 11 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labelOf, key) => {
    const buttons = keys.map((k) => button(labelOf(k), () => { state[key] = k; render(); }));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const segs = [seg(T.scorer, SCORERS, (k) => T.scorers[k], 'scorer'), seg(T.cut, [0, 1, 2], (k) => T.cuts[k], 'cut')];
  const kValue = h('b');
  const kInput = h('input', { type: 'range', min: 1, max: 40, step: 1, value: state.k, 'aria-label': T.budget, onInput: () => { state.k = +kInput.value; render(); } });
  const control = h('div', { class: 'mlgd__eta mlsp__control' }, h('label', {}, h('span', {}, T.budget, ' ', kValue), kInput));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlrv__svg', role: 'img', 'aria-label': T.label });
  const cells = T.cells.map((name) => ({ name, value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlsp__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, h('span', {}, c.name), c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-controls' }, ...segs.map((x) => x.node)), control, h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  function render() {
    const score = scores(state.scorer);
    const high = isHigh(CUTS[state.cut]);
    const order = ranking(score);
    const total = high.filter(Boolean).length;
    const hits = hitsAt(score, high, state.k);
    const chance = (state.k * total) / N;
    const err = rmse(score);
    const pairs = pairShare(score, high);

    kValue.textContent = String(state.k);
    kInput.setAttribute('aria-valuetext', T.budgetText(state.k));
    for (const sg of segs) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(sg.keys[i] === state[sg.key])));

    svg.replaceChildren();
    order.forEach((patient, rank) => {
      const x = 10 + (rank % COLS) * CELL;
      const y = 28 + Math.floor(rank / COLS) * CELL;
      const cls = `mlrv__cell ${high[patient] ? 'mlrv__cell--high' : 'mlrv__cell--low'}${rank < state.k ? ' mlrv__cell--picked' : ''}`;
      svg.append(s('rect', { class: cls, x, y, width: CELL - 3, height: CELL - 3, rx: 3 }));
    });
    svg.append(s('text', { class: 'mlrv__label', x: 10, y: 16 }, T.rankNote));
    svg.setAttribute('aria-label', T.summarySvg(state.k, hits, total));

    const values = [`${hits} of ${state.k}`, chance.toFixed(1), err.toFixed(1), pairs.toFixed(3)];
    cells.forEach((c, i) => { c.value.textContent = values[i]; });
    status.textContent = T.status(state.scorer, hits, state.k, chance.toFixed(1), total);
  }

  render();
}
