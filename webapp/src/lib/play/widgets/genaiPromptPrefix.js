import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_W } from '../../../config/play-genai-w.js';
import { BLOCK, LAYOUTS, PRINTED_POSITIONS, changeAt, cost, requests } from '../traces/genaiPromptPrefix.js';

export const SHEET = 'genaiw';
const T = PLAY_GENAI_W.prefix;
const num = (x) => x.toLocaleString('en-US');

/** Program 1 of lesson 00: four requests cut into 16-token blocks, which blocks an earlier request already stored, and where one changed token falls in a 96-token prompt. */
export function mount(body) {
  const state = { layout: 'static', pos: 47 };
  const rowsFor = () => requests(state.layout);

  const buttons = LAYOUTS.map((id) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.layout = id; paintLayout(); stepper.go(at); } }, T.layouts[id]));
  const rows = [0, 1, 2, 3].map(() => {
    const squares = Array.from({ length: 6 }, () => h('span', { class: 'gw__block' }));
    const tail = h('span', { class: 'gw__tail' });
    const sum = h('b', { class: 'gw__mono' });
    const el = h('li', { class: 'gw__req' }, h('p', { class: 'gw__reqhead' }, h('span', { class: 'gw__reqname' }), ' ', sum), h('div', { class: 'gw__blocks' }, ...squares, tail));
    return { el, squares, tail, sum, name: el.querySelector('.gw__reqname') };
  });
  const totals = h('p', { class: 'gw__fact gw__fact--wide' });
  let at = 0;

  function paintRows(i) {
    at = i;
    const list = rowsFor();
    rows.forEach((row, r) => {
      const d = list[r];
      const reached = r + 1 <= i;
      row.el.className = `gw__req${reached ? '' : ' is-later'}${r + 1 === i ? ' is-now' : ''}`;
      row.name.textContent = T.row(r + 1, d.query.ts);
      row.sum.textContent = reached ? T.rowSummary(d.hit, d.blocks, d.hit * BLOCK) : T.notYet;
      row.squares.forEach((sq, b) => {
        const hit = reached && b < d.hit;
        const ts = state.layout === 'volatile' && b === 0;
        sq.className = `gw__block${reached ? (hit ? ' is-hit' : ' is-new') : ''}`;
        sq.setAttribute('aria-label', reached ? T.blockLabel(b + 1, hit, ts) : `${T.block(b + 1)}: ${T.notYet}`);
        sq.replaceChildren(h('span', {}, String(b + 1), ts ? ' ts' : ''), h('small', {}, reached ? (hit ? T.reused : T.stored) : ''));
      });
      row.tail.textContent = T.tail(d.tail, state.layout === 'static');
    });
    const last = i > 0 ? list[i - 1] : null;
    const share = last ? ((100 * last.cached) / last.total).toFixed(1) : '0.0';
    totals.replaceChildren(h('span', { class: 'gw__factlabel' }, T.totals), h('b', {}, last ? T.totalsLine(last.total, last.cached, share, cost(last.total, last.cached).toFixed(6)) : '0 tokens sent'));
  }

  function paintLayout() {
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(LAYOUTS[k] === state.layout)));
  }

  body.append(h('p', { class: 'gw__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gw__btnrow', role: 'group', 'aria-label': T.layoutLabel }, h('span', { class: 'gw__hint' }, T.layoutLabel), ...buttons));

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: 5,
    build(stage) { stage.replaceChildren(h('h4', { class: 'gw__h' }, T.stageTitle), h('ol', { class: 'gw__reqs' }, ...rows.map((r) => r.el)), totals); },
    render(i) { paintRows(i); },
    caption(i) {
      if (i === 0) return T.start;
      const d = rowsFor()[i - 1];
      return T.step(i, d.hit, d.blocks, d.cached, d.total);
    }
  });
  paintLayout();

  const posValue = h('b', { class: 'gw__mono' });
  const posInput = h('input', { type: 'range', min: '0', max: '95', step: '1', 'aria-label': T.posSlider, onInput: () => { state.pos = whole(posInput.value, 0, 95, state.pos); paintPos(); } });
  const posSquares = Array.from({ length: 6 }, () => h('span', { class: 'gw__block gw__block--small' }));
  const posResult = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const posTable = h('div', { class: 'gw__tablewrap' });

  function paintPos() {
    const r = changeAt(state.pos);
    posValue.textContent = String(state.pos);
    posInput.value = String(state.pos);
    posInput.setAttribute('aria-valuetext', T.posValue(state.pos));
    posSquares.forEach((sq, b) => {
      const hit = b < r.hit;
      const holds = Math.floor(state.pos / BLOCK) === b;
      sq.className = `gw__block gw__block--small ${hit ? 'is-hit' : 'is-new'}`;
      sq.setAttribute('aria-label', `${T.block(b + 1)}: ${hit ? T.reused : T.stored}${holds ? ', holds the changed token' : ''}`);
      sq.replaceChildren(h('span', {}, String(b + 1), holds ? ' *' : ''), h('small', {}, hit ? T.reused : T.stored));
    });
    posResult.textContent = T.posResult(state.pos, r.hit, r.blocks, r.tokens);
    posTable.replaceChildren(h('table', { class: 'gw__table' }, h('thead', {}, h('tr', {}, ...T.posHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...PRINTED_POSITIONS.map((p) => { const c = changeAt(p); return h('tr', { class: p === state.pos ? 'is-now' : '' }, h('th', { scope: 'row' }, String(p)), h('td', {}, `${c.hit} of ${c.blocks}`), h('td', {}, num(c.tokens))); }))));
  }

  body.append(h('h4', { class: 'gw__h' }, T.posTitle),
    h('label', { class: 'gw__slide' }, h('span', {}, T.posSlider, ' ', posValue), posInput),
    h('div', { class: 'gw__blocks gw__blocks--pos' }, ...posSquares), posResult, posTable,
    h('p', { class: 'gw__hint' }, T.posNote), h('p', { class: 'gw__hint' }, T.note));
  paintPos();
}
