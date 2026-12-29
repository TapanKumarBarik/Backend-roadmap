import { h, whole } from '../dom.js';
import { PLAY_GENAI_T } from '../../../config/play-genai-t.js';
import { DENSE, BM25, DENSE_ALONE_RECALL1, FILTER_RUNS, GOLD, QUESTION, RECALL, fuse, goldRank, recordedAt } from '../traces/genaiLcFusion.js';

export const SHEET = 'genait';
const T = PLAY_GENAI_T.fusion;
const five = (x) => x.toFixed(5);

/** Rank fusion on the lesson's one printed question: a slider for the keyword weight re-orders the fused list live; the recall of the 32 labelled questions is the lesson's recorded run. */
export function mount(body) {
  const state = { tenths: 5 };
  const range = h('input', { type: 'range', min: '0', max: '10', step: '1', 'aria-label': T.weightLabel, onInput: () => { state.tenths = whole(range.value, 0, 10, state.tenths); render(); } });
  const value = h('b', { class: 'gt__mono' });
  const caption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gt__facts' });
  const lists = h('div', { class: 'gt__lists' });

  const recallTable = (rows) => h('div', { class: 'gt__tablewrap' }, h('table', { class: 'gt__table gt__table--num' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.name), h('td', {}, r.r1.toFixed(2)), h('td', {}, r.r3.toFixed(2)), h('td', {}, r.mrr.toFixed(2)))))));
  const filterTable = h('div', { class: 'gt__tablewrap' }, h('table', { class: 'gt__table gt__table--num' }, h('thead', {}, h('tr', {}, ...T.filterHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...FILTER_RUNS.flatMap((g) => g.rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, `${g.tenants}`), h('td', {}, String(r.k)), h('td', {}, `${r.pre} / 16`),
      h('td', {}, `${r.post} / 16`, r.empty ? h('small', {}, T.filterEmpty(r.empty)) : null)))))));

  body.append(h('p', { class: 'gt__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('p', { class: 'gt__hint' }, h('b', {}, `${T.question}: `), QUESTION, h('br', {}), h('b', {}, `${T.goldLabel}: `), GOLD),
    h('label', { class: 'gt__slide' }, h('span', {}, T.weightLabel, ' ', value), range), caption, facts, lists,
    h('h4', { class: 'gt__h' }, T.tableTitle), ...Object.keys(RECALL).flatMap((k) => [h('p', { class: 'gt__label' }, T.sets[k]), recallTable(RECALL[k])]),
    h('h4', { class: 'gt__h' }, T.filterTitle), h('p', { class: 'gt__hint' }, T.filterToy), filterTable, h('p', { class: 'gt__hint' }, T.note));

  const listOf = (title, items) => h('div', { class: 'gt__list' }, h('h5', {}, title), h('ol', {}, ...items));
  const item = (id, extra, right) => h('li', { class: right ? 'is-gold' : '' }, h('span', { class: 'gt__id' }, id, right ? h('em', {}, ` (${T.rightMark})`) : null), extra ? h('small', {}, extra) : null);

  function render() {
    const k = state.tenths / 10;
    const d = (10 - state.tenths) / 10;
    const label = T.weights(k.toFixed(1), d.toFixed(1));
    value.textContent = label;
    range.value = String(state.tenths);
    range.setAttribute('aria-valuetext', label);
    const f = fuse(k, d);
    const rank = goldRank(f);
    caption.textContent = T.caption(rank, f[0].id, GOLD, k.toFixed(1), d.toFixed(1));
    const rec = recordedAt(k);
    const gap = f[0].score - f[1].score;
    facts.replaceChildren(
      h('p', { class: `gt__fact${rank === 1 ? ' gt__fact--win' : ''}` }, h('span', { class: 'gt__factlabel' }, T.rankFact), h('b', {}, String(rank)), h('small', {}, T.rankHow(f.length))),
      h('p', { class: 'gt__fact' }, h('span', { class: 'gt__factlabel' }, T.recallFact), h('b', {}, rec ? rec.recall1.toFixed(2) : T.none), h('small', {}, rec ? T.recallHow(DENSE_ALONE_RECALL1.toFixed(2)) : T.recallNone)),
      h('p', { class: 'gt__fact' }, h('span', { class: 'gt__factlabel' }, T.marginFact), h('b', {}, five(gap)), h('small', {}, T.marginHow)));
    lists.replaceChildren(
      listOf(T.listVector, DENSE.map((id, i) => item(`${i + 1}. ${id}`, null, id === GOLD))),
      listOf(T.listKeyword, BM25.map((id, i) => item(`${i + 1}. ${id}`, null, id === GOLD))),
      listOf(T.listFused, f.map((r, i) => item(`${i + 1}. ${r.id}`, T.partLine(r.ranks.dense ? five(r.dense) : T.notIn, r.ranks.bm25 ? five(r.bm25) : T.notIn, five(r.score)), r.id === GOLD))));
  }
  render();
}
