import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_N } from '../../../config/play-genai-n.js';
import { num } from '../format.js';
import { GRAD_BYTES, cost, ringFactor, ringSteps, rootFactor, sentPerRank } from '../traces/genaiRing.js';

export const SHEET = 'genain';
const T = PLAY_GENAI_N.ring;
const RANKS = [2, 3, 4, 5, 6];
const TABLE = [2, 4, 8, 64];

/** Step through a ring all-reduce: each rank holds one number per chunk, every step sends one chunk to the right-hand neighbour, and after 2 (P - 1) steps every rank has every sum. */
export function mount(body) {
  const state = { P: 4, index: 0 };
  let run = ringSteps(state.P);

  const rankButtons = RANKS.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.P = p; refresh(); } }, String(p)));
  const grid = h('div', { class: 'gn__ring', role: 'table', 'aria-label': T.gridLabel });
  const moves = h('p', { class: 'gn__hint gn__mono' });
  const sentLine = h('p', { class: 'gn__hint' });
  const costBox = h('div', { class: 'gn__facts' });
  const tableBox = h('div', { class: 'gn__tablewrap' });

  body.append(h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.ranks), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.ranks }, ...rankButtons))),
    h('p', { class: 'gn__hint' }, T.start));

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length,
    build(stage) { stage.replaceChildren(grid, moves, sentLine); },
    render(i) { state.index = i; renderStep(); },
    caption(i) { return captionFor(i); }
  });
  body.append(h('h4', { class: 'gn__h' }, T.costTitle), costBox, tableBox);

  function captionFor(i) {
    const { P } = state;
    const s = run.steps[i];
    if (i === 0) return T.startCaption(P, 2 * (P - 1));
    if (s.phase === 'reduce') return T.reduceCaption(s.n, P - 1, i === P - 1 ? T.owns : '');
    return T.gatherCaption(s.n, P - 1, i === run.steps.length - 1 ? T.allDone(run.total.map(num).join(', ')) : '');
  }

  function renderStep() {
    const { P, index } = state;
    const s = run.steps[index];
    const cells = [h('div', { class: 'gn__rrow gn__rhead', role: 'row', style: `--cols:${P}` }, h('span', { role: 'columnheader' }, ''), ...Array.from({ length: P }, (_, c) => h('span', { role: 'columnheader' }, T.chunk(c))))];
    for (let r = 0; r < P; r++) {
      const into = s.moves.find((mv) => mv.to === r);
      cells.push(h('div', { class: 'gn__rrow', role: 'row', style: `--cols:${P}` },
        h('span', { class: 'gn__rname', role: 'rowheader' }, T.rank(r)),
        ...s.grid[r].map((v, c) => {
          const got = into && into.chunk === c;
          const done = v === run.total[c];
          return h('span', { class: `gn__cell${got ? ' is-got' : ''}${done ? ' is-done' : ''}`, role: 'cell', 'aria-label': T.cellLabel(r, c, v, got ? (s.phase === 'reduce' ? T.added(num(into.value)) : T.copied) : '', done) },
            h('b', {}, num(v)), got ? h('small', {}, s.phase === 'reduce' ? `+${num(into.value)}` : T.copied) : (done ? h('small', {}, T.doneMark) : null));
        })));
    }
    grid.replaceChildren(...cells);
    moves.textContent = index === 0 ? T.noMoves : s.moves.map((mv) => T.move(mv.from, mv.to, mv.chunk, num(mv.value))).join('  ');
    sentLine.textContent = T.sentLine(s.sent[0], sentPerRank(P), P);
    renderCost();
  }

  function renderCost() {
    const { P } = state;
    const c = cost(P);
    const fact = (label, value, how) => h('p', { class: 'gn__fact' }, h('span', { class: 'gn__factlabel' }, label), h('b', {}, value), how ? h('small', {}, how) : null);
    costBox.replaceChildren(
      fact(T.factors.ring, ringFactor(P).toFixed(4), T.factors.ringHow(P)),
      fact(T.factors.root, String(rootFactor(P)), T.factors.rootHow),
      fact(T.factors.bytes, `${(c.bytes / 1e9).toFixed(2)} GB`, T.factors.bytesHow(P, (GRAD_BYTES / 1e9).toFixed(2))),
      fact(T.factors.time, `${c.nvlinkMs.toFixed(1)} ms · ${c.pcieMs.toFixed(1)} ms`, T.factors.timeHow));
    tableBox.replaceChildren(h('table', { class: 'gn__table' },
      h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...TABLE.map((p) => {
        const r = cost(p);
        return h('tr', { class: p === P ? 'is-now' : null }, h('th', { scope: 'row' }, String(p)), h('td', {}, `${(r.bytes / 1e9).toFixed(2)} GB`), h('td', {}, `${r.nvlinkMs.toFixed(1)} ms`), h('td', {}, `${r.pcieMs.toFixed(1)} ms`));
      }))), h('p', { class: 'gn__hint' }, T.tableNote));
  }

  function refresh() {
    run = ringSteps(state.P);
    rankButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(RANKS[i] === state.P)));
    stepper.setCount(run.steps.length, 0);
  }
  refresh();
}
